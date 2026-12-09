#!/usr/bin/env python3
"""Read official Google APIs, output aggregate JSON to stdout. No dependencies or writes."""
import argparse, datetime as dt, json, os, sys
from urllib.request import Request, urlopen
from urllib.parse import quote
from zoneinfo import ZoneInfo

GA = "558313622"
GSC = "sc-domain:lacoloradacocina.com.ar"
EVENTS = {"whatsapp_click":"whatsappClicks","phone_click":"phoneClicks","directions_click":"directionsClicks","blog_cta_click":"blogClicks","flyer_visit":"flyerVisits","promo_add":"promoAdds"}
# Approximate city centroids for the schematic map; never derived from individual addresses.
LOCAL = {"san isidro":(-34.47,-58.51),"boulogne":(-34.51,-58.57),"martínez":(-34.49,-58.50),"martinez":(-34.49,-58.50),"san fernando":(-34.44,-58.56),"tigre":(-34.43,-58.58),"vicente lópez":(-34.52,-58.48),"olivos":(-34.51,-58.49),"beccar":(-34.46,-58.53),"buenos aires":(-34.60,-58.38)}
def post(url, body):
    req=Request(url,data=json.dumps(body).encode(),headers={"Authorization":"Bearer "+os.environ["GOOGLE_ACCESS_TOKEN"],"Content-Type":"application/json"},method="POST")
    with urlopen(req,timeout=30) as response: return json.load(response)
def ga(start,end,dims,metrics,filter_=None):
    body={"dateRanges":[{"startDate":start,"endDate":end}],"dimensions":[{"name":x} for x in dims],"metrics":[{"name":x} for x in metrics],"limit":10000}
    if filter_: body["dimensionFilter"]=filter_
    report=post("https://analyticsdata.googleapis.com/v1beta/properties/"+GA+":runReport",body)
    rows=report.get("rows",[])
    if report.get("rowCount",0)>len(rows): raise ValueError("GA4 report truncated")
    # A thresholded report can omit rows; do not present an incomplete breakdown as complete.
    meta=report.get("metadata",{})
    if meta.get("subjectToThresholding") or meta.get("dataLossFromOtherRow") or meta.get("samplingMetadatas"):
        raise ValueError("GA4 report thresholded, sampled or incomplete")
    return [({k:x["value"] for k,x in zip(dims,row.get("dimensionValues",[]))},{k:int(x["value"]) for k,x in zip(metrics,row["metricValues"])}) for row in rows]
def gsc(start,end,dims):
    return post("https://www.googleapis.com/webmasters/v3/sites/"+quote(GSC,safe="")+"/searchAnalytics/query",{"startDate":start,"endDate":end,"dimensions":dims,"type":"web","dataState":"final","rowLimit":500}).get("rows",[])
def guarded(label,fn,default=None):
    try: return fn()
    except Exception as exc:
        print(label+": "+type(exc).__name__+" (check read permissions and source)",file=sys.stderr)
        return default
def totals(start,end):
    rows=ga(start,end,[],["activeUsers","sessions","screenPageViews","engagedSessions"])
    if not rows:return {}
    m=rows[0][1]
    return dict(users=m["activeUsers"],sessions=m["sessions"],pageViews=m["screenPageViews"],engagedSessions=m["engagedSessions"])
def event_rows(start,end,dims):
    return ga(start,end,dims+["eventName"],["eventCount"],{"filter":{"fieldName":"eventName","inListFilter":{"values":list(EVENTS)}}})
def group_campaign(d):
    campaign=d["sessionCampaignName"].lower(); channel=d["sessionDefaultChannelGroup"].lower()
    if campaign in ("volante_v1","oficinas"):return campaign
    if channel=="direct":return "direct"
    if channel in ("(not set)","unassigned",""):return "unknown"
    return "other"
def snapshot(start,end):
    p={"from":start,"to":end}
    p["ga4"]=guarded("GA4 totals",lambda:totals(start,end),{})
    events=guarded("GA4 events",lambda:event_rows(start,end,[]),[])
    for d,m in events:p["ga4"][EVENTS[d["eventName"]]]=m["eventCount"]
    # Sessions filtered by eventName, not number of clicks. Keep unavailable if no row.
    contact=guarded("GA4 contact sessions",lambda:ga(start,end,[],["sessions"],{"filter":{"fieldName":"eventName","stringFilter":{"matchType":"EXACT","value":"whatsapp_click"}}}),[])
    if contact:
        n=contact[0][1]["sessions"]
        if p["ga4"].get("sessions",n)>=n:p["ga4"]["contactSessions"]=n
        else:print("GA4 contact sessions inconsistent with total",file=sys.stderr)
    dims=["sessionCampaignName","sessionDefaultChannelGroup"]
    campaign={}
    for d,m in guarded("GA4 campaign sessions",lambda:ga(start,end,dims,["sessions"]),[]):
        row=campaign.setdefault(group_campaign(d),{})
        row["sessions"]=row.get("sessions",0)+m["sessions"]
    for d,m in guarded("GA4 campaign events",lambda:event_rows(start,end,dims),[]):
        row=campaign.setdefault(group_campaign(d),{}); k=EVENTS[d["eventName"]]
        row[k]=row.get(k,0)+m["eventCount"]
    p["campaigns"]=[{"id":k,"metrics":v} for k,v in campaign.items()]
    for key,dim,metric,alias in [("channels","sessionDefaultChannelGroup","sessions","sessions"),("devices","deviceCategory","sessions","sessions"),("pages","pagePath","screenPageViews","pageViews")]:
        rows=guarded("GA4 "+key,lambda:ga(start,end,[dim],[metric]),[])
        p[key]=[{"label":d[dim][:160],"metrics":{alias:m[metric]}} for d,m in sorted(rows,key=lambda x:-x[1][metric])[:100] if d[dim] and not any(c in d[dim] for c in "<>\r\n")]
    geo=guarded("GA4 cities",lambda:ga(start,end,["city","region","country"],["sessions","activeUsers"]),[])
    p["geo"]=[]
    for d,m in geo:
        city=d["city"]
        if m["sessions"]<5 or city=="(not set)" or not city:continue
        row={"city":city,"region":d["region"]+" · "+d["country"],"sessions":m["sessions"],"users":m["activeUsers"]}
        coords=LOCAL.get(city.lower()) if d["country"]=="Argentina" else None
        if coords:row["lat"],row["lon"]=coords
        p["geo"].append(row)
    p["geo"]=sorted(p["geo"],key=lambda x:-x["sessions"])[:500]
    daily={}
    for d,m in guarded("GA4 daily",lambda:ga(start,end,["date"],["sessions"]),[]):
        date=dt.datetime.strptime(d["date"],"%Y%m%d").date().isoformat();daily.setdefault(date,{})["sessions"]=m["sessions"]
    for d,m in guarded("GA4 daily events",lambda:event_rows(start,end,["date"]),[]):
        date=dt.datetime.strptime(d["date"],"%Y%m%d").date().isoformat();daily.setdefault(date,{})[EVENTS[d["eventName"]]]=m["eventCount"]
    seo=guarded("GSC totals",lambda:gsc(start,end,[]),[])
    if seo:p["gsc"]={k:seo[0][k] for k in ("clicks","impressions","ctr","position")}
    for row in guarded("GSC daily",lambda:gsc(start,end,["date"]),[]):
        daily.setdefault(row["keys"][0],{})["clicks"]=row["clicks"]
    # Search queries are not exported automatically: they can contain personal information.
    p["daily"]=[{"date":k,"metrics":v} for k,v in sorted(daily.items())]
    return p
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--end",type=dt.date.fromisoformat,default=dt.datetime.now(ZoneInfo("America/Argentina/Buenos_Aires")).date()-dt.timedelta(days=3))
    args=parser.parse_args()
    if not os.getenv("GOOGLE_ACCESS_TOKEN"):parser.error("Set GOOGLE_ACCESS_TOKEN in the local environment (read-only Google OAuth scopes). Never commit it.")
    periods=[]
    for days in (7,28):
        for shift in (0,days):
            end=args.end-dt.timedelta(days=shift);start=end-dt.timedelta(days=days-1)
            periods.append(snapshot(start.isoformat(),end.isoformat()))
    if not any(p.get("ga4") or p.get("gsc") for p in periods):
        parser.error("No source returned totals. Check credentials and property access.")
    print(json.dumps({"schema":"lc-web-metrics-v2","property":GSC,"gaProperty":GA,"periods":periods},ensure_ascii=False,indent=2))
if __name__=="__main__":main()
