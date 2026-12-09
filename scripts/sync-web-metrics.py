#!/usr/bin/env python3
"""Scheduled GA4/GSC read-only collection. No secrets or reports in logs/artifacts."""
import base64, datetime, json, os, subprocess, sys, tempfile, time
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from pathlib import Path

ROOT=Path(__file__).resolve().parent
SYNC_URL="https://gwvaixuymtctmzrfoewl.supabase.co/functions/v1/la-colorada-web-metrics"
def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")
def token():
    config=json.loads(os.environ["LC_GOOGLE_SERVICE_ACCOUNT"])
    now=int(time.time())
    header=b64(json.dumps({"alg":"RS256","typ":"JWT"}).encode())
    claims=b64(json.dumps({"iss":config["client_email"],"scope":"https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly","aud":"https://oauth2.googleapis.com/token","iat":now,"exp":now+3600}).encode())
    body=(header+"."+claims).encode()
    with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8") as key:
        key.write(config["private_key"]);key.flush()
        signature=subprocess.run(["openssl","dgst","-sha256","-sign",key.name],input=body,capture_output=True,check=True).stdout
    req=Request("https://oauth2.googleapis.com/token",data=urlencode({"grant_type":"urn:ietf:params:oauth:grant-type:jwt-bearer","assertion":body.decode()+"."+b64(signature)}).encode(),method="POST")
    with urlopen(req,timeout=30) as res:return json.load(res)["access_token"]
def main():
    secret=os.environ.get("LC_METRICS_INGEST_SECRET","")
    if len(secret)<32 or not os.environ.get("LC_GOOGLE_SERVICE_ACCOUNT"):
        print("Missing LC_GOOGLE_SERVICE_ACCOUNT or LC_METRICS_INGEST_SECRET",file=sys.stderr);return 1
    try:
        env=dict(os.environ,GOOGLE_ACCESS_TOKEN=token())
        # No files, no stdout report, no inherited Google credentials in subsequent requests.
        run=subprocess.run([sys.executable,str(ROOT/"export-web-metrics.py")],env=env,capture_output=True,check=True,timeout=540)
        report=json.loads(run.stdout)
        partial=bool(run.stderr.strip()) or any("sessions" not in p.get("ga4",{}) or not p.get("gsc") for p in report["periods"])
        subprocess.run(["node","--input-type=module","-e",'import {parseReport} from "./tools/precios-local/metrics-model.js"; let input="";for await (const chunk of process.stdin)input+=chunk;parseReport(JSON.parse(input));'],cwd=ROOT.parent,input=run.stdout,capture_output=True,check=True,timeout=15)
        req=Request(SYNC_URL,data=json.dumps({"action":"ingest","report":report,"partial":partial},ensure_ascii=False).encode(),headers={"Content-Type":"application/json","X-LC-Metrics-Ingest":secret},method="POST")
        with urlopen(req,timeout=30) as res: result=json.load(res)
        if result.get("ok") is not True:raise RuntimeError("snapshot not acknowledged")
        print("Snapshot stored in Supabase; partial="+str(partial).lower())
        return 0
    except Exception as exc:
        print("Sync failed: "+type(exc).__name__+" (check Google access, function and secret). Last stored snapshot remains available.",file=sys.stderr);return 1
if __name__=="__main__":sys.exit(main())
