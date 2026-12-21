# Vercel deployment checklist

- [ ] Push this project to a private GitHub repository.
- [ ] Import the repository into Vercel.
- [ ] Connect Turso from the Vercel Marketplace.
- [ ] Confirm `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` exist.
- [ ] Add `DASHBOARD_API_KEY` (random secret).
- [ ] Add `CRON_SECRET` (different random secret).
- [ ] Add market provider variables only after verifying Nifty 500 TRI data.
- [ ] Add Meta WhatsApp Cloud API variables and approved template details.
- [ ] Redeploy after environment variables are added.
- [ ] Open `/api/health` and confirm database connection.
- [ ] Open the dashboard, set backend URL and dashboard API key, then connect.
- [ ] Save reserve, reference peak, cycle label, and crash allocation.
- [ ] Send a WhatsApp test alert.
- [ ] Confirm the scheduled job appears in Vercel Schedules/Cron Jobs.
- [ ] For 30-minute monitoring, use Pro or an external scheduler; Hobby Cron is daily only.
