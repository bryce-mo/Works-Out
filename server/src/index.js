/* Works Out: the part that knows the answers. The web page only ever gets clues that are already out.
   POST /play   everything a player does
   POST /admin  everything the portal in Bryce App does
   Both take JSON sent as plain text, which saves the browser an extra request each time. */
export{Game}from'./game.js';
export default{async fetch(req,env){
  const origin=req.headers.get('origin'),ok=origin===env.APP_ORIGIN,path=new URL(req.url).pathname;
  const cors={'access-control-allow-origin':env.APP_ORIGIN,vary:'origin','cache-control':'no-store','content-type':'application/json'};
  if(path==='/')return new Response('Works Out is running.');
  if(req.method!=='POST'||!ok||path!=='/play'&&path!=='/admin')return Response.json({error:'Nothing here.'},{status:404,headers:cors});
  const r=await env.GAME.get(env.GAME.idFromName('main')).fetch(req);
  return new Response(r.body,{status:r.status,headers:cors});
}};
