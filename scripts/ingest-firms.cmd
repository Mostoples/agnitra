@echo off
rem Ambil hotspot NASA FIRMS -> Firebase /sat/firms. Dijalankan Windows Task Scheduler tiap 30 menit.
rem Butuh kunci service account di secrets\firebase-service-account.json. Log: data\firms-ingest.log
cd /d C:\Users\mosto\Desktop\agnitra
if not exist data mkdir data
node scripts\ingest-firms.js >> data\firms-ingest.log 2>&1
