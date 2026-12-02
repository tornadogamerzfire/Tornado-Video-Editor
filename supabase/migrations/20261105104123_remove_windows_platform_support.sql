-- Removes Windows-only platform support while preserving Android and Website.
-- This migration was applied to the live Tornado Video Editor Supabase project.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.user_devices WHERE platform = 'windows') THEN
    RAISE EXCEPTION 'Windows device rows exist; refusing to alter platform constraint until records are reviewed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.app_releases WHERE platform = 'windows') THEN
    RAISE EXCEPTION 'Windows release rows exist; refusing to alter platform constraint until records are reviewed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.announcements WHERE target_platform = 'windows') THEN
    RAISE EXCEPTION 'Windows announcement rows exist; refusing to alter platform constraint until records are reviewed';
  END IF;
END
$$;

ALTER TABLE public.user_devices
  DROP CONSTRAINT IF EXISTS user_devices_platform_check;
ALTER TABLE public.user_devices
  ADD CONSTRAINT user_devices_platform_check
  CHECK (platform = ANY (ARRAY['android'::text, 'web'::text]));

ALTER TABLE public.app_releases
  DROP CONSTRAINT IF EXISTS app_releases_platform_check;
ALTER TABLE public.app_releases
  ADD CONSTRAINT app_releases_platform_check
  CHECK (platform = 'android'::text);

ALTER TABLE public.announcements
  DROP CONSTRAINT IF EXISTS announcements_target_platform_check;
ALTER TABLE public.announcements
  ADD CONSTRAINT announcements_target_platform_check
  CHECK (
    target_platform IS NULL
    OR target_platform = ANY (ARRAY['android'::text, 'all'::text])
  );
