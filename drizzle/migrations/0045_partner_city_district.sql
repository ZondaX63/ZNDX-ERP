-- Separate province (il) and district (ilçe) on partner cards and company settings for e-documents.
ALTER TABLE public.business_partners ADD COLUMN IF NOT EXISTS city text, ADD COLUMN IF NOT EXISTS district text;
ALTER TABLE public.company_settings ADD COLUMN IF NOT EXISTS city text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS district text NOT NULL DEFAULT '';
GRANT INSERT (city, district), UPDATE (city, district) ON public.business_partners TO authenticated;

-- Backfill: addresses that end with "İlçe/İl" move that tail into the new columns.
UPDATE public.business_partners b
SET district = x.m[1], city = x.m[2],
    address = NULLIF(regexp_replace(b.address, '[\s,]*[A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]+\s*/\s*[A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]+\s*$', ''), '')
FROM (SELECT id, regexp_match(address, '([A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]+)\s*/\s*([A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]+)\s*$') AS m
      FROM public.business_partners WHERE city IS NULL AND district IS NULL) x
WHERE x.id = b.id AND x.m IS NOT NULL;

UPDATE public.company_settings s
SET district = x.m[1], city = x.m[2],
    address = regexp_replace(s.address, '[\s,]*[A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]+\s*/\s*[A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]+\s*$', '')
FROM (SELECT id, regexp_match(address, '([A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]+)\s*/\s*([A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]+)\s*$') AS m
      FROM public.company_settings WHERE city = '' AND district = '') x
WHERE x.id = s.id AND x.m IS NOT NULL;

-- Approved registrations keep il/ilçe in their own columns instead of appending them to the address.
CREATE OR REPLACE FUNCTION public.pre_registration_approve(_id uuid, _actor uuid, _plan text, _apps text[], _modules text[], _max_products integer, _max_users integer, _expires_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.pre_registrations; cid uuid;
BEGIN
 IF NOT public.has_role(_actor,'platform_admin') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 SELECT * INTO r FROM public.pre_registrations WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Başvuru bulunamadı'; END IF;
 IF r.status='approved' THEN RETURN r.company_id; END IF;
 IF r.status<>'pending' THEN RAISE EXCEPTION 'Başvuru beklemede değil'; END IF;
 PERFORM public.platform_license_validate(_apps,_modules,_max_products,_max_users);
 IF length(trim(coalesce(_plan,'')))=0 THEN RAISE EXCEPTION 'Paket adı zorunlu'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=r.provision_user_id AND lower(email)=r.email) THEN RAISE EXCEPTION 'Başvuruya ait hesap hazırlanmadı'; END IF;
 INSERT INTO public.companies(name,tax_number,tax_office,created_by) VALUES(r.company_name,r.tax_number,r.tax_office,r.provision_user_id) RETURNING id INTO cid;
 UPDATE public.tenant_licenses SET plan=_plan,apps=_apps,modules=_modules,max_products=_max_products,max_users=_max_users,expires_at=_expires_at,catalog_version=2 WHERE company_id=cid;
 INSERT INTO public.company_members(company_id,user_id,role) VALUES(cid,r.provision_user_id,'owner');
 INSERT INTO public.company_settings(company_id,address,city,district,phone,email) VALUES(cid,r.address,r.city,r.district,r.phone,r.email) ON CONFLICT(company_id) DO UPDATE SET address=EXCLUDED.address,city=EXCLUDED.city,district=EXCLUDED.district,phone=EXCLUDED.phone,email=EXCLUDED.email;
 UPDATE public.pre_registrations SET company_id=cid,status='approved',reviewed_by=_actor,reviewed_at=now() WHERE id=_id;
 INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES(cid,_actor,'pre_registrations',_id,'basvuru_onay',jsonb_build_object('plan',_plan,'apps',_apps,'modules',_modules));
 RETURN cid;
END $function$;
