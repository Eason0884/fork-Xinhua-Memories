// The CDN caches HTML by URL. Keep the default destination and its linked assets together.
export function entryVersion(html,stylesheet){
 const refs=[...html.matchAll(/(?:href|src)="(?:\.?\/)([\w.-]+\.(?:css|js))\?v=([\w.-]+)"/g)];
 const version=refs.find(([,name])=>name===stylesheet)?.[2];
 if(!version)throw Error('Missing version for '+stylesheet);
 const assets=refs.filter(([,name])=>name!=='network.js').map(([,name,v])=>name+'?v='+v+'"');
 return {version,matches:body=>assets.every(asset=>body.includes('/'+asset))};
}
