// Only a dedicated, website-restricted browser key. Never return a server key.
export default function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).end();
  return res.status(200).json({browserKey:process.env.GOOGLE_MAPS_BROWSER_KEY||null});
}
