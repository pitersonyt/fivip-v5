-- 08:00 America/Lima = 13:00 UTC; preserve the existing job and command.
SELECT cron.schedule('fivip-daily-operations-notice','0 13 * * *','SELECT public.fivip_daily_operations_notice();');
