-- Missing quantities on a posted sale are commitments, not additional stock movements.
-- Nullable columns keep older company snapshots restorable.
ALTER TABLE public.document_items
  ADD COLUMN IF NOT EXISTS backorder_quantity numeric(18,4) CHECK (backorder_quantity >= 0 AND backorder_quantity <= quantity),
  ADD COLUMN IF NOT EXISTS backorder_delivered_quantity numeric(18,4) CHECK (backorder_delivered_quantity >= 0 AND backorder_delivered_quantity <= coalesce(backorder_quantity,0)),
  ADD COLUMN IF NOT EXISTS backorder_cancelled_quantity numeric(18,4) CHECK (backorder_cancelled_quantity >= 0 AND backorder_cancelled_quantity <= quantity);
CREATE INDEX IF NOT EXISTS document_items_backorder_idx ON public.document_items(company_id, product_id, document_id) WHERE backorder_quantity > 0;

-- A negative product balance already accounts for the undelivered sale. Physical stock
-- is therefore the balance plus total open commitments. Receipts make the oldest
-- commitments ready first; delivery itself must never deduct stock a second time.
CREATE OR REPLACE VIEW public.sale_backorders WITH (security_invoker = true) AS
WITH sold AS (
  SELECT i.company_id, i.document_id, i.product_id,
    sum(i.backorder_quantity) AS backorder_quantity,
    sum(coalesce(i.backorder_delivered_quantity,0)) AS delivered_quantity
  FROM public.document_items i
  JOIN public.documents d ON d.id=i.document_id AND d.company_id=i.company_id
  WHERE i.backorder_quantity > 0 AND d.type IN ('sale_invoice','pos_sale')
    AND d.status IN ('approved','paid','partially_paid','completed')
  GROUP BY i.company_id,i.document_id,i.product_id
), returned AS (
  SELECT d.company_id, d.source_document_id, i.product_id, sum(coalesce(i.backorder_cancelled_quantity,0)) AS returned_quantity
  FROM public.documents d JOIN public.document_items i ON i.document_id=d.id AND i.company_id=d.company_id
  WHERE d.type='sales_return' AND d.source_document_id IS NOT NULL
    AND d.status IN ('approved','paid','partially_paid','completed')
  GROUP BY d.company_id,d.source_document_id,i.product_id
), open_rows AS (
  SELECT s.*, coalesce(r.returned_quantity,0) AS returned_quantity,
    greatest(0,s.backorder_quantity-s.delivered_quantity-coalesce(r.returned_quantity,0)) AS remaining_quantity,
    d.doc_number,d.type AS document_type,d.doc_date,d.created_at,d.business_partner_id AS partner_id,
    b.name AS partner_name,b.phone AS partner_phone,p.name AS product_name,p.sku,p.unit,p.quantity AS stock_quantity
  FROM sold s JOIN public.documents d ON d.id=s.document_id AND d.company_id=s.company_id
  JOIN public.products p ON p.id=s.product_id AND p.company_id=s.company_id
  LEFT JOIN public.business_partners b ON b.id=d.business_partner_id AND b.company_id=d.company_id
  LEFT JOIN returned r ON r.company_id=s.company_id AND r.source_document_id=s.document_id AND r.product_id=s.product_id
), allocated AS (
  SELECT o.*, least(remaining_quantity,greatest(0,stock_quantity
    + sum(remaining_quantity) OVER (PARTITION BY company_id,product_id)
    - coalesce(sum(remaining_quantity) OVER (PARTITION BY company_id,product_id ORDER BY created_at,document_id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),0))) AS ready_quantity
  FROM open_rows o
), incoming AS (
  SELECT i.company_id,i.product_id,sum(i.quantity) AS incoming_quantity
  FROM public.document_items i JOIN public.documents d ON d.id=i.document_id AND d.company_id=i.company_id
  WHERE d.type='purchase_order' AND d.status IN ('approved','sent')
  GROUP BY i.company_id,i.product_id
), ordered AS (
  SELECT a.*, least(a.remaining_quantity-a.ready_quantity,greatest(0,coalesce(i.incoming_quantity,0)
    - coalesce(sum(a.remaining_quantity-a.ready_quantity) OVER (PARTITION BY a.company_id,a.product_id ORDER BY a.created_at,a.document_id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),0))) AS ordered_quantity
  FROM allocated a LEFT JOIN incoming i ON i.company_id=a.company_id AND i.product_id=a.product_id
)
SELECT o.*,remaining_quantity-ready_quantity-ordered_quantity AS purchase_needed FROM ordered o;
GRANT SELECT ON public.sale_backorders TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.backorder_open_quantity(_company_id uuid,_product_id uuid)
RETURNS numeric LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT coalesce(sum(remaining_quantity),0) FROM public.sale_backorders WHERE company_id=_company_id AND product_id=_product_id
$$;
REVOKE ALL ON FUNCTION public.backorder_open_quantity(uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.backorder_deliver(_document_id uuid,_product_id uuid,_quantity numeric,_operation_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.documents; previous uuid; ready numeric; remaining numeric; it record; delivered numeric;
BEGIN
 SELECT * INTO d FROM public.documents WHERE id=_document_id FOR UPDATE;
 IF NOT FOUND OR NOT public.is_company_member(d.company_id) OR d.type NOT IN ('sale_invoice','pos_sale')
    OR NOT ((d.type='pos_sale' AND public.has_company_permission(d.company_id,'pos.sell')) OR public.has_company_permission(d.company_id,'documents.create')) THEN
   RAISE EXCEPTION 'Belge bulunamadı veya yetkiniz yok';
 END IF;
 IF _quantity IS NULL OR _quantity::text IN ('NaN','Infinity','-Infinity') OR _quantity<=0 OR round(_quantity,4)<>_quantity THEN RAISE EXCEPTION 'Geçersiz teslim miktarı'; END IF;
 previous:=public.operation_begin(d.company_id,_operation_key,'backorder_deliver',jsonb_build_object('document',_document_id,'product',_product_id,'quantity',_quantity));
 IF previous IS NOT NULL THEN RETURN previous; END IF;
 PERFORM 1 FROM public.products WHERE company_id=d.company_id AND id=_product_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Ürün bulunamadı'; END IF;
 SELECT ready_quantity INTO ready FROM public.sale_backorders WHERE company_id=d.company_id AND document_id=d.id AND product_id=_product_id;
 IF NOT FOUND OR coalesce(ready,0)<_quantity THEN RAISE EXCEPTION 'Teslime hazır miktar değişti veya yetersiz. Listeyi yenileyin.'; END IF;
 remaining:=_quantity;
 FOR it IN SELECT id,backorder_quantity,coalesce(backorder_delivered_quantity,0) AS delivered_quantity
   FROM public.document_items WHERE company_id=d.company_id AND document_id=d.id AND product_id=_product_id AND backorder_quantity>coalesce(backorder_delivered_quantity,0) ORDER BY id FOR UPDATE
 LOOP
   delivered:=least(remaining,it.backorder_quantity-it.delivered_quantity);
   UPDATE public.document_items SET backorder_delivered_quantity=it.delivered_quantity+delivered WHERE id=it.id AND company_id=d.company_id;
   remaining:=remaining-delivered;
   EXIT WHEN remaining=0;
 END LOOP;
 IF remaining<>0 THEN RAISE EXCEPTION 'Teslim miktarı tutarsız'; END IF;
 INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES(d.company_id,auth.uid(),'documents',d.id,'backorder_delivered',jsonb_build_object('product_id',_product_id,'quantity',_quantity));
 UPDATE public.operation_requests SET result_id=d.id WHERE company_id=d.company_id AND operation_key=_operation_key;
 RETURN d.id;
END $$;
REVOKE ALL ON FUNCTION public.backorder_deliver(uuid,uuid,numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.backorder_deliver(uuid,uuid,numeric,text) TO authenticated;

-- Patch the deployed posting functions in place, preserving their existing permissions,
-- numbering, cost snapshots and four-discount logic. The receipt path is allowed to
-- reduce an existing deficit, while only an expressly approved sale may increase one.
DO $migration$
DECLARE def text; original text;
BEGIN
 original:=pg_get_functiondef('public.document_create(uuid,public.document_type,uuid,timestamptz,timestamptz,text,jsonb,text,boolean)'::regprocedure);
 def:=replace(original,'_stock_sign int;','_backorder numeric; _approved_backorder numeric; _cancel_backorder numeric; _stock_sign int;');
 def:=replace(def,'IF _q IS NULL OR _q <= 0 THEN','IF _q IS NULL OR _q::text IN (''NaN'',''Infinity'',''-Infinity'') OR _q <= 0 OR round(_q,4)<>_q THEN');
 def:=replace(def,'_gross := round(_q * _price, 2);', $patch$
    _backorder := 0;
    _cancel_backorder:=CASE WHEN _stock_sign=1 AND _type='sales_return' THEN coalesce((_it->>'backorder_cancelled_quantity')::numeric,0) ELSE 0 END;
    IF _cancel_backorder::text IN ('NaN','Infinity','-Infinity') OR _cancel_backorder<0 OR _cancel_backorder>_q OR round(_cancel_backorder,4)<>_cancel_backorder THEN RAISE EXCEPTION 'Geçersiz teslim bekleyen iade miktarı'; END IF;
    IF _stock_sign=-1 AND _type='sale_invoice' THEN
      _backorder:=greatest(0,_q-greatest(_p.quantity,0));
      IF _backorder>0 THEN
        _approved_backorder:=coalesce((_it->>'backorder_approved_quantity')::numeric,0);
        IF NOT _partner.is_active OR _partner.type NOT IN ('customer','both') OR _partner.name ~* '^(perakende[[:space:]]+müşteri|isimsiz müşteri)' OR lower(trim(_partner.name))='perakende' THEN
          RAISE EXCEPTION 'Eksik stoklu satış için kayıtlı bir müşteri seçin';
        END IF;
        IF _approved_backorder::text IN ('NaN','Infinity','-Infinity') OR _approved_backorder< _backorder OR _approved_backorder>_q OR round(_approved_backorder,4)<>_approved_backorder THEN
          RAISE EXCEPTION 'Stok yetersiz: % (eksik: %). Sipariş verilecek miktarı yeniden onaylayın.', _p.name,_backorder;
        END IF;
      END IF;
    END IF;
    _gross := round(_q * _price, 2);$patch$);
 def:=replace(def,'discount_rate4, total, product_name_snapshot','discount_rate4, backorder_quantity, backorder_cancelled_quantity, total, product_name_snapshot');
 def:=replace(def,'_disc3, _disc4, _net + _linevat','_disc3, _disc4, nullif(_backorder,0), nullif(_cancel_backorder,0), _net + _linevat');
 def:=replace(def,'IF _p.quantity + _stock_sign * _q < 0 THEN','IF _stock_sign<0 AND _type<>''sale_invoice'' AND _p.quantity + _stock_sign * _q < 0 THEN');
 IF def=original OR position('_backorder := 0' in def)=0 OR position('backorder_quantity, backorder_cancelled_quantity, total' in def)=0 OR position('_stock_sign<0' in def)=0 THEN RAISE EXCEPTION 'document_create backorder patch mismatch'; END IF;
 EXECUTE def;

 -- Returns of goods already handed over and cancellations of undelivered units
 -- both reverse the original sale financially, but only the latter reduces the queue.
 original:=pg_get_functiondef('public.document_return_create(uuid,jsonb,text,text)'::regprocedure);
 def:=replace(original,'_returned numeric;','_returned numeric; _pending numeric; _cancel_pending numeric; _return_qty numeric;');
 def:=replace(def,'_items := _items || jsonb_build_array', $patch$
    _return_qty:=(_l->>'quantity')::numeric;
    SELECT coalesce(max(remaining_quantity),0) INTO _pending FROM public.sale_backorders WHERE company_id=_src.company_id AND document_id=_src.id AND product_id=_it.product_id;
    _cancel_pending:=coalesce((_l->>'backorder_cancel_quantity')::numeric,least(_pending,_return_qty));
    IF _cancel_pending::text IN ('NaN','Infinity','-Infinity') OR _cancel_pending<0 OR _cancel_pending>_pending OR _cancel_pending>_return_qty OR _return_qty-_cancel_pending>_it.quantity-_returned-_pending THEN RAISE EXCEPTION 'Teslim edilen ve teslim bekleyen iade miktarlarını kontrol edin'; END IF;
    _items := _items || jsonb_build_array$patch$);
 def:=replace(def,'''unit_price'', _it.unit_price,','''backorder_cancelled_quantity'', _cancel_pending, ''unit_price'', _it.unit_price,');
 IF def=original OR position('_cancel_pending numeric' in def)=0 OR position('backorder_cancelled_quantity' in def)=0 THEN RAISE EXCEPTION 'document_return_create backorder patch mismatch'; END IF;
 EXECUTE def;

 original:=pg_get_functiondef('public.document_cancel(uuid,text)'::regprocedure);
 def:=replace(original,'IF _p.quantity - _m.quantity < 0 THEN', $patch$IF _m.quantity>0 AND _p.quantity - _m.quantity + public.backorder_open_quantity(_d.company_id,_p.id)
   + (CASE WHEN _d.type='sales_return' AND _d.source_document_id IS NOT NULL THEN coalesce((SELECT greatest(0,backorder_quantity-delivered_quantity-greatest(0,returned_quantity-coalesce((SELECT sum(backorder_cancelled_quantity) FROM public.document_items WHERE company_id=_d.company_id AND document_id=_d.id AND product_id=_p.id),0)))-remaining_quantity FROM public.sale_backorders WHERE company_id=_d.company_id AND document_id=_d.source_document_id AND product_id=_p.id),0) ELSE 0 END) < 0 THEN$patch$);
 -- A sale with active returns cannot be cancelled as well, otherwise both would restore stock.
 def:=replace(def,'IF _d.status = ''cancelled'' THEN RETURN; END IF;', $patch$IF _d.status = 'cancelled' THEN RETURN; END IF;
  IF EXISTS(SELECT 1 FROM public.document_items WHERE document_id=_d.id AND backorder_quantity>0) AND EXISTS(SELECT 1 FROM public.documents WHERE company_id=_d.company_id AND source_document_id=_d.id AND type='sales_return' AND status<>'cancelled') THEN RAISE EXCEPTION 'Önce bağlı iade belgelerini iptal edin'; END IF;$patch$);
 def:=replace(def,'_d.type IN (''sale_invoice'',''purchase_return'')','_d.type IN (''sale_invoice'',''pos_sale'',''purchase_return'')');
 IF def=original OR position('backorder_open_quantity' in def)=0 OR position('Önce bağlı iade' in def)=0 THEN RAISE EXCEPTION 'document_cancel backorder patch mismatch'; END IF;
 EXECUTE def;

 original:=pg_get_functiondef('public.stock_adjust(uuid,public.stock_movement_type,numeric,text,text)'::regprocedure);
 def:=replace(original,'WHEN _type = ''inventory_count'' THEN _quantity - _p.quantity','WHEN _type = ''inventory_count'' THEN _quantity - public.backorder_open_quantity(_p.company_id,_p.id) - _p.quantity');
 def:=replace(def,'IF _p.quantity + _delta < 0 THEN','IF (_type=''inventory_count'' AND _quantity<0) OR (_type<>''inventory_count'' AND _delta<0 AND _p.quantity + _delta < 0) THEN');
 IF def=original OR position('backorder_open_quantity' in def)=0 OR position('_delta<0' in def)=0 THEN RAISE EXCEPTION 'stock_adjust backorder patch mismatch'; END IF;
 EXECUTE def;

 original:=pg_get_functiondef('public.inventory_count_post(uuid,text,text,jsonb,text)'::regprocedure);
 def:=replace(original,'expected IS DISTINCT FROM p.quantity','expected IS DISTINCT FROM (p.quantity+public.backorder_open_quantity(_company_id,p.id))');
 def:=replace(def,'IF counted<>p.quantity THEN','IF counted<>expected THEN');
 IF def=original OR position('backorder_open_quantity' in def)=0 OR position('IF counted<>expected THEN' in def)=0 THEN RAISE EXCEPTION 'inventory_count_post backorder patch mismatch'; END IF;
 EXECUTE def;

 -- Existing conversion callers retain their three-argument contract; the approval
 -- overload adds explicit line-level consent and binds it to the retry payload.
 original:=pg_get_functiondef('public.document_convert(uuid,public.document_type,text)'::regprocedure);
 def:=replace(original,'_operation_key text)','_operation_key text, _backorder_approvals jsonb)');
 def:=replace(def,'''source'',_source_id,''target'',_target_type)','''source'',_source_id,''target'',_target_type,''backorders'',_backorder_approvals)');
 def:=replace(def,'''product_id'',product_id,''quantity'',quantity','''product_id'',product_id,''quantity'',quantity,''backorder_approved_quantity'',coalesce((_backorder_approvals->>id::text)::numeric,0)');
 IF def=original OR position('_backorder_approvals jsonb' in def)=0 OR position('backorder_approved_quantity' in def)=0 THEN RAISE EXCEPTION 'document_convert backorder patch mismatch'; END IF;
 EXECUTE def;
 REVOKE ALL ON FUNCTION public.document_convert(uuid,public.document_type,text,jsonb) FROM PUBLIC,anon;
 GRANT EXECUTE ON FUNCTION public.document_convert(uuid,public.document_type,text,jsonb) TO authenticated;

 original:=pg_get_functiondef('public.delivery_note_create(uuid,text,text,date,text,text)'::regprocedure);
 def:=replace(original,'RAISE EXCEPTION ''Önce onaylı fatura oluşturun''; END IF;', $patch$RAISE EXCEPTION 'Önce onaylı fatura oluşturun'; END IF;
 IF EXISTS(SELECT 1 FROM public.sale_backorders WHERE company_id=d.company_id AND document_id=d.id AND remaining_quantity>0) THEN RAISE EXCEPTION 'Tam irsaliye düzenlemeden önce eksik ürünlerin teslimatını tamamlayın'; END IF;$patch$);
 IF def=original OR position('eksik ürünlerin teslimatını' in def)=0 THEN RAISE EXCEPTION 'delivery_note_create backorder patch mismatch'; END IF;
 EXECUTE def;
END $migration$;
NOTIFY pgrst, 'reload schema';
