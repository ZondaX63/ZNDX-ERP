-- Run against a disposable local PostgreSQL database with the ZNDX schema and test auth helpers. All fixture writes are rolled back.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
INSERT INTO auth.users(id,email) VALUES(auth.uid(),'qa@example.invalid');
INSERT INTO public.companies(id,name,created_by) VALUES('10000000-0000-4000-8000-000000000002','QA Backorder',auth.uid());
UPDATE public.tenant_licenses SET apps=ARRAY['stock','sales','finance'],modules=ARRAY['documents','pos','returns','counts','purchase_suggestions','partners','cash_bank','payments'],max_products=100,max_users=10 WHERE company_id='10000000-0000-4000-8000-000000000002';
INSERT INTO public.company_members(company_id,user_id,role) VALUES('10000000-0000-4000-8000-000000000002',auth.uid(),'owner');
SET LOCAL ROLE authenticated;
DO $$
DECLARE cid uuid:='10000000-0000-4000-8000-000000000002'; p uuid; p2 uuid; customer uuid; vendor uuid; sale1 uuid; sale2 uuid; ret uuid; pos uuid; receipt uuid; it uuid; order_id uuid; converted_id uuid; row record; rejected boolean:=false;
BEGIN
 INSERT INTO public.products(company_id,sku,name) VALUES(cid,'QA-1','Backorder') RETURNING id INTO p;
 INSERT INTO public.products(company_id,sku,name) VALUES(cid,'QA-2','Second') RETURNING id INTO p2;
 INSERT INTO public.business_partners(company_id,name,type) VALUES(cid,'QA Customer','customer') RETURNING id INTO customer;
 INSERT INTO public.business_partners(company_id,name,type) VALUES(cid,'QA Supplier','supplier') RETURNING id INTO vendor;
 BEGIN
   PERFORM public.document_create(cid,'sale_invoice',customer,now(),NULL,'',jsonb_build_array(jsonb_build_object('product_id',p,'quantity',3,'unit_price',10,'vat_rate',20)),'qa-sale-blocked',true);
 EXCEPTION WHEN OTHERS THEN rejected:=SQLERRM LIKE '%Stok yetersiz%'; END;
 IF NOT rejected OR (SELECT quantity FROM public.products WHERE id=p)<>0 THEN RAISE EXCEPTION 'unapproved shortage was not blocked'; END IF;
 sale1:=public.document_create(cid,'sale_invoice',customer,now(),NULL,'',jsonb_build_array(jsonb_build_object('product_id',p,'quantity',3,'unit_price',10,'vat_rate',20,'backorder_approved_quantity',3)),'qa-sale-one',true);
 sale2:=public.document_create(cid,'sale_invoice',customer,now(),NULL,'',jsonb_build_array(jsonb_build_object('product_id',p,'quantity',2,'unit_price',10,'vat_rate',20,'backorder_approved_quantity',2)),'qa-sale-two',true);
 IF (SELECT quantity FROM public.products WHERE id=p)<>-5 THEN RAISE EXCEPTION 'negative stock must equal -5'; END IF;
 rejected:=false;
 BEGIN UPDATE public.document_items SET backorder_delivered_quantity=1 WHERE document_id=sale1;
 EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'clients must not edit delivery quantities'; END IF;
 receipt:=public.document_create(cid,'purchase_invoice',vendor,now(),NULL,'',jsonb_build_array(jsonb_build_object('product_id',p,'quantity',2,'unit_price',5,'vat_rate',20)),'qa-receipt-one',true);
 IF (SELECT quantity FROM public.products WHERE id=p)<>-3 THEN RAISE EXCEPTION 'partial receipt did not reduce deficit'; END IF;
 -- Transaction timestamps match; FIFO tie-breaker is document id. Check first row.
 SELECT * INTO row FROM public.sale_backorders WHERE company_id=cid AND product_id=p ORDER BY created_at,document_id LIMIT 1;
 IF row.ready_quantity<>2 OR (SELECT sum(ready_quantity) FROM public.sale_backorders WHERE product_id=p)<>2 THEN RAISE EXCEPTION 'FIFO readiness wrong'; END IF;
 PERFORM public.backorder_deliver(row.document_id,p,1,'qa-delivery-one');
 PERFORM public.backorder_deliver(row.document_id,p,1,'qa-delivery-one');
 IF (SELECT sum(delivered_quantity) FROM public.sale_backorders WHERE product_id=p)<>1 OR (SELECT quantity FROM public.products WHERE id=p)<>-3 THEN RAISE EXCEPTION 'delivery must be retry safe and not move stock'; END IF;
 -- A purchase cancellation cannot remove units already handed over.
 rejected:=false;
 BEGIN PERFORM public.document_cancel(receipt,'QA'); EXCEPTION WHEN OTHERS THEN rejected:=SQLERRM LIKE '%eksiye%'; END;
 IF NOT rejected THEN RAISE EXCEPTION 'receipt reversal after handover must fail'; END IF;
 -- Returning a physically handed-over unit must not cancel a different pending unit.
 SELECT id INTO it FROM public.document_items WHERE document_id=row.document_id AND product_id=p;
 ret:=public.document_return_create(row.document_id,jsonb_build_array(jsonb_build_object('item_id',it,'quantity',1,'backorder_cancel_quantity',0)),'qa-physical-return','QA');
 IF (SELECT remaining_quantity FROM public.sale_backorders WHERE document_id=row.document_id AND product_id=p)<>row.remaining_quantity-1 OR (SELECT quantity FROM public.products WHERE id=p)<>-2 THEN RAISE EXCEPTION 'physical return incorrectly closed pending delivery'; END IF;
 PERFORM public.document_cancel(ret,'QA');
 IF (SELECT quantity FROM public.products WHERE id=p)<>-3 THEN RAISE EXCEPTION 'physical return reversal wrong'; END IF;
 -- POS uses the same approved deficit and retains the pending line.
 pos:=public.pos_sale_post(cid,customer,NULL,jsonb_build_array(jsonb_build_object('product_id',p2,'quantity',4,'unit_price',10,'vat_rate',20,'backorder_approved_quantity',4)),'qa-pos-one','QA');
 IF (SELECT quantity FROM public.products WHERE id=p2)<>-4 OR (SELECT remaining_quantity FROM public.sale_backorders WHERE document_id=pos)<>4 THEN RAISE EXCEPTION 'POS deferred sale wrong'; END IF;
 SELECT id INTO it FROM public.document_items WHERE document_id=pos;
 ret:=public.document_return_create(pos,jsonb_build_array(jsonb_build_object('item_id',it,'quantity',1)),'qa-pos-return','QA');
 IF (SELECT quantity FROM public.products WHERE id=p2)<>-3 OR (SELECT remaining_quantity FROM public.sale_backorders WHERE document_id=pos)<>3 THEN RAISE EXCEPTION 'undelivered return did not reduce shortage'; END IF;
 PERFORM public.document_cancel(ret,'QA');
 IF (SELECT quantity FROM public.products WHERE id=p2)<>-4 OR (SELECT remaining_quantity FROM public.sale_backorders WHERE document_id=pos)<>4 THEN RAISE EXCEPTION 'return reversal did not reopen shortage'; END IF;
 PERFORM public.stock_adjust(p2,'manual_in',1,'QA','qa-manual-in');
 IF (SELECT quantity FROM public.products WHERE id=p2)<>-3 OR (SELECT ready_quantity FROM public.sale_backorders WHERE document_id=pos)<>1 THEN RAISE EXCEPTION 'manual receipt wrong'; END IF;
 PERFORM public.inventory_count_post(cid,'QA count','QA',jsonb_build_array(jsonb_build_object('product_id',p2,'expected_quantity',1,'counted_quantity',0)),'qa-count');
 IF (SELECT quantity FROM public.products WHERE id=p2)<>-4 THEN RAISE EXCEPTION 'physical count must preserve shortage'; END IF;
 PERFORM public.document_cancel(pos,'QA');
 IF (SELECT quantity FROM public.products WHERE id=p2)<>0 OR EXISTS(SELECT 1 FROM public.sale_backorders WHERE document_id=pos) THEN RAISE EXCEPTION 'POS cancellation wrong'; END IF;
 order_id:=public.document_create(cid,'sale_order',customer,now(),NULL,'',jsonb_build_array(jsonb_build_object('product_id',p2,'quantity',2,'unit_price',10,'vat_rate',20)),'qa-sale-order',true);
 SELECT id INTO it FROM public.document_items WHERE document_id=order_id;
 converted_id:=public.document_convert(order_id,'sale_invoice','qa-convert',jsonb_build_object(it::text,2));
 IF (SELECT quantity FROM public.products WHERE id=p2)<>-2 OR (SELECT remaining_quantity FROM public.sale_backorders WHERE document_id=converted_id)<>2 THEN RAISE EXCEPTION 'order conversion shortage wrong'; END IF;
 order_id:=public.document_create(cid,'purchase_order',vendor,now(),NULL,'',jsonb_build_array(jsonb_build_object('product_id',p2,'quantity',2,'unit_price',5,'vat_rate',20)),'qa-procurement',true);
 IF (SELECT ordered_quantity FROM public.sale_backorders WHERE document_id=converted_id)<>2 OR (SELECT purchase_needed FROM public.sale_backorders WHERE document_id=converted_id)<>0 THEN RAISE EXCEPTION 'pending purchase order not reflected in customer queue'; END IF;
 PERFORM public.document_convert(order_id,'purchase_invoice','qa-procurement-invoice');
 IF (SELECT ready_quantity FROM public.sale_backorders WHERE document_id=converted_id)<>2 OR (SELECT ordered_quantity FROM public.sale_backorders WHERE document_id=converted_id)<>0 THEN RAISE EXCEPTION 'received purchase order not ready for delivery'; END IF;
 PERFORM set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000099',true);
 IF EXISTS(SELECT 1 FROM public.sale_backorders WHERE company_id=cid) THEN RAISE EXCEPTION 'cross-tenant shortage data exposed'; END IF;
 PERFORM set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 RAISE NOTICE 'PASS: approvals, negative stock, receipts, FIFO, delivery retry, reversal, POS, returns, physical counts and order conversion';
END $$;
ROLLBACK;
