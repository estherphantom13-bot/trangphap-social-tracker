import {readFile,writeFile,rename} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

export const platforms=['facebook','tiktok','threads','weibo','xiaohongshu','youtube'];
const fields=['like','comment','share','view'];
const domains={facebook:['facebook.com','fb.com','fb.watch'],tiktok:['tiktok.com'],threads:['threads.net','threads.com'],weibo:['weibo.com','weibo.cn'],xiaohongshu:['xiaohongshu.com','xhslink.com'],youtube:['youtube.com','youtu.be']};
const configPath=new URL('../config.json',import.meta.url);
const dataPath=new URL('../docs/data.json',import.meta.url);
const tempPath=new URL('../docs/data.json.tmp',import.meta.url);
const now=()=>new Date().toISOString();
const monthVN=()=>new Date(Date.now()+25200000).toISOString().slice(0,7);
export function count(v){
  if(typeof v!=='string'&&typeof v!=='number')return null;
  const m=String(v).trim().replace(/,/g,'').match(/^(\d+(?:\.\d+)?)\s*([kKmMbB万萬亿億])?$/);
  if(!m)return null;
  const n=Math.round(Number(m[1])*({k:1000,m:1000000,b:1000000000,'万':10000,'萬':10000,'亿':100000000,'億':100000000}[m[2]?.toLowerCase()]??1));
  return Number.isSafeInteger(n)&&n>=0?n:null;
}
export function date(v){
  if(v==null||v==='')return null;
  const d=new Date(typeof v==='number'||/^\d{10,13}$/.test(String(v))?Number(v)*(Number(v)<1e12?1000:1):v);
  return Number.isFinite(d.getTime())?d.toISOString():null;
}
export function link(p,v){
  try{
    const u=new URL(v);
    if(u.protocol!=='https:'||u.username||u.password||!domains[p]?.some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))return null;
    const allowed=p==='facebook'?['story_fbid','id','fbid','v']:p==='youtube'?['v']:p==='xiaohongshu'?['xsec_token','xsec_source']:[];
    for(const k of [...u.searchParams.keys()])if(!allowed.includes(k))u.searchParams.delete(k);
    u.hash='';
    return u.href;
  }catch{return null;}
}
function id(v){return typeof v==='string'&&v.trim()?v.trim():Number.isSafeInteger(v)?String(v):null;}
export function clean(p,r){
  const i=id(r.id), u=link(p,r.link);
  if(!i||!u)return null;
  return {platform:p,id:i,link:u,publishedAt:date(r.publishedAt),like:count(r.like),comment:count(r.comment),share:count(r.share),view:count(r.view)};
}
export function normalize(p,r){
  if(!r||typeof r!=='object'||r.error||r.found===false)return null;
  let a;
  switch(p){
    case 'facebook':a=[r.postId??r.id,r.url??r.permalink_url??r.canonical_uri_with_fallback,r.date??r.time,r.likesCount??r.likes,r.commentsCount,r.sharesCount,r.viewsCount??r.play_count];break;
    case 'tiktok':a=[r.id,r.webVideoUrl,r.createTimeISO??r.createTime,r.diggCount,r.commentCount,r.shareCount,r.playCount];break;
    case 'threads':if(r.isReply===true||r.type==='reply')return null;a=[r.postId??r.postCode,r.postUrl??r.url,r.createdAt??r.timestamp,r.likeCount,r.replyCount,r.shareCount??r.repostCount,r.viewCount];break;
    case 'weibo':if(r.kind&&r.kind!=='post')return null;a=[r.id,r.url,r.published_at,r.metrics?.likes,r.metrics?.comments,r.metrics?.reposts,r.metrics?.views];break;
    case 'xiaohongshu':if(r.kind&&r.kind!=='note')return null;a=[r.id,r.url,r.published_at,r.metrics?.likes,r.metrics?.comments,r.metrics?.shares,r.metrics?.views];break;
    case 'youtube':a=[r.id,r.url,r.date,r.likes,r.commentsCount,null,r.viewCount];break;
    default:return null;
  }
  return clean(p,Object.fromEntries(['id','link','publishedAt',...fields].map((k,i)=>[k,a[i]])));
}
export function makeInput(p,terms,n){
  if(!Array.isArray(terms)||!terms.length||terms.some(t=>typeof t!=='string'||!t.trim()))throw Error('Từ khóa không hợp lệ');
  terms=[...new Set(terms.map(x=>x.trim()))];const each=Math.floor(n/terms.length);
  if(each<1)throw Error('Quá nhiều từ khóa so với giới hạn');
  const tags=terms.map(t=>t.replace(/^#+/,''));
  switch(p){
    case 'facebook':return {keywordList:tags,resultsLimit:each};
    case 'tiktok':return {hashtags:tags,resultsPerPage:each,shouldDownloadVideos:false,shouldDownloadCovers:false};
    case 'threads':return {keywords:terms,maxPosts:each,sortBy:'recent',searchType:'posts',exactMatch:true,onlyNewPosts:false,includeReplies:false,includeParentPost:false,includeAuthorDetails:false,includeViews:true};
    case 'weibo':if(each<10)throw Error('Weibo cần ít nhất 10 bài/từ khóa');return {searchQueries:terms,maxPostsPerQuery:each,hotSearch:false};
    case 'xiaohongshu':if(each<20)throw Error('Xiaohongshu cần ít nhất 20 bài/từ khóa');return {searchQueries:terms,maxNotesPerQuery:each,sort:'latest',fullText:false};
    case 'youtube':return {searchQueries:terms,maxResults:Math.ceil(each*.7),maxResultsShorts:Math.floor(each*.3),maxResultStreams:0,transcriptionAndSubtitle:'NONE'};
    default:throw Error('Nền tảng chưa hỗ trợ');
  }
}
export function postKey(p){
  // Threads actors may use numeric IDs or shortcodes for the same post.
  const code=p.platform==='threads'?new URL(p.link).pathname.match(/\/post\/([^/]+)/)?.[1]:null;
  return p.platform+':'+(code??p.id);
}
export function merge(store,p){
  const k=postKey(p),old=store.get(k);
  store.set(k,old?{...old,...Object.fromEntries(Object.entries(p).filter(([,v])=>v!==null)),id:old.id}:p);
  return !old;
}
// The ledger records net changes only for metrics known both before and after a rescan.
export function recordObservation(ledger,prior,post){
  ledger.observations++;
  if(!prior){ledger.newPosts++;return;}
  for(const f of fields)if(Number.isSafeInteger(prior[f])&&Number.isSafeInteger(post[f])){
    ledger[f]+=post[f]-prior[f];ledger[f+'Pairs']++;
  }
}
export function pricingLimit(price,n,cap){
  if(!price)throw Error('Không xác minh được mô hình tính phí');
  if(price.pricingModel==='PAY_PER_EVENT'){
    if(Number(price.minimalMaxTotalChargeUsd??0)>cap||price.isPPEPlatformUsagePaidByUser===true)throw Error('Actor có phí tối thiểu hoặc phụ phí vượt giới hạn');
    return {limit:n,model:price.pricingModel};
  }
  if(price.pricingModel==='PRICE_PER_DATASET_ITEM'){
    const unit=Number(price.pricePerUnitUsd??price.tieredPricing?.FREE?.tieredPricePerUnitUsd??price.tieredPricing?.FREE?.pricePerUnitUsd??NaN);
    if(!Number.isFinite(unit)||unit<=0)throw Error('Không xác minh được đơn giá');
    const limit=Math.min(n,Math.floor((cap+1e-9)/unit));
    if(limit<1)throw Error('Giá mỗi bài vượt giới hạn');
    return {limit,model:price.pricingModel};
  }
  throw Error('Mô hình tính phí không phù hợp ngân sách');
}
function actorPath(a){
  if(typeof a!=='string'||!/^[\w.-]+\/[\w-]+$/.test(a))throw Error('Tên Actor không hợp lệ');
  return '/acts/'+encodeURIComponent(a.replace('/','~'));
}
async function api(path,options={}){
  const token=process.env.APIFY_TOKEN;
  if(!token)throw Error('Chưa cấu hình APIFY_TOKEN');
  let response;
  try{response=await fetch('https://api.apify.com/v2'+path,{...options,redirect:'error',signal:AbortSignal.timeout(75000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'}});}
  catch{throw Error('Không kết nối được Apify hoặc hết thời gian chờ');}
  if(!response.ok)throw Error('Apify HTTP '+response.status);
  try{return await response.json();}catch{throw Error('JSON Apify không hợp lệ');}
}
async function price(a,n,cap){
  const {data}=await api(actorPath(a));
  const prices=(data?.pricingInfos??[]).filter(p=>Date.parse(p.startedAt)<=Date.now()).sort((a,b)=>Date.parse(b.startedAt)-Date.parse(a.startedAt));
  return pricingLimit(data?.currentPricingInfo??prices[0],n,cap);
}
async function actor(a,input,n,cap,seconds,model){
  const q=new URLSearchParams({maxTotalChargeUsd:String(cap),timeout:String(seconds),waitForFinish:'0'});
  if(model==='PRICE_PER_DATASET_ITEM')q.set('maxItems',String(n));
  let {data:r}=await api(actorPath(a)+'/runs?'+q,{method:'POST',body:JSON.stringify(input)});
  if(!r?.id)throw Error('Không có ID Actor run');
  const path='/actor-runs/'+encodeURIComponent(r.id),deadline=Date.now()+(seconds+90)*1000;
  try{
    while(!['SUCCEEDED','FAILED','ABORTED','TIMED-OUT'].includes(r.status)){
      if(Date.now()>deadline)throw Error('Actor hết thời gian chờ');
      await sleep(5000);r=(await api(path)).data;
      if(!r)throw Error('Không đọc được trạng thái');
    }
  }catch(e){try{await api(path+'/abort',{method:'POST'});}catch{}throw e;}
  if(r.status!=='SUCCEEDED')throw Error('Actor kết thúc: '+r.status);
  if(!r.defaultDatasetId)throw Error('Không có dataset');
  const rows=await api('/datasets/'+encodeURIComponent(r.defaultDatasetId)+'/items?format=json&limit=100');
  if(!Array.isArray(rows))throw Error('Dataset không hợp lệ');
  return rows;
}
async function save(data){await writeFile(tempPath,JSON.stringify(data,null,2)+'\n');await rename(tempPath,dataPath);}
export async function collect(){
  const c=JSON.parse(await readFile(configPath,'utf8')),prev=JSON.parse(await readFile(dataPath,'utf8'));
  const cap=Number(c.maxTotalChargeUsd),budget=Number(c.monthlyBudgetUsd);
  if(!(cap>0&&cap<=.06&&budget>0&&budget<=4.8))throw Error('Giới hạn chi phí không hợp lệ');
  const month=monthVN(),unit=Math.ceil(cap*10000),max=Math.floor(budget*10000);
  let reserve=prev.budget?.month===month?Math.round(Number(prev.budget.reservedUsd)*10000):0;
  if(!Number.isSafeInteger(reserve)||reserve<0)throw Error('Ngân sách cũ không hợp lệ');
  const store=new Map(),statuses={...prev.platforms},monthlyChanges=prev.monthlyChanges??{};
  const selected=process.env.COLLECT_PLATFORM??'all';
  if(selected!=='all'&&!platforms.includes(selected))throw Error('Nền tảng chọn không hợp lệ');
  for(const p of prev.posts??[]){if(platforms.includes(p.platform)){const cleanPost=clean(p.platform,p);if(cleanPost)merge(store,cleanPost);}}
  const result=()=>({schemaVersion:1,updatedAt:now(),budget:{month,reservedUsd:reserve/10000,monthlyBudgetUsd:budget},platforms:statuses,monthlyChanges,posts:[...store.values()].sort((a,b)=>(b.publishedAt??'').localeCompare(a.publishedAt??'')||a.id.localeCompare(b.id))});
  for(const p of platforms){
    const s=c.platforms?.[p],old=statuses[p];
    if((selected!=='all'&&selected!==p)||(process.env.RETRY_FAILED_ONLY==='true'&&selected==='all'&&old?.status!=='error')){if(old)statuses[p]={...old,added:0};continue;}
    const st={enabled:s?.enabled===true,status:'pending',message:'',lastAttemptAt:now(),lastSuccessAt:old?.lastSuccessAt??null,scanned:0,added:0};
    statuses[p]=st;
    try{
      if(!st.enabled){st.status='disabled';st.message='Đã tắt';continue;}
      if(reserve+unit>max){st.status='skipped';st.message='Đã đạt ngân sách tháng';continue;}
      const requested=Math.min(20,Number(c.maxPostsPerPlatform),Number(s.maxPosts));
      if(!Number.isInteger(requested)||requested<1)throw Error('Giới hạn bài không hợp lệ');
      const pr=await price(s.actor,requested,cap);
      const input=makeInput(p,s.keywords,pr.limit);
      reserve+=unit;
      st.message='Đang thu thập';
      await save(result());
      const rows=await actor(s.actor,input,pr.limit,cap,Math.min(300,Math.max(30,Number(c.actorTimeoutSeconds)||300)),pr.model);
      const unique=new Map();let invalid=0;
      for(const r of rows){
        const post=normalize(p,r);
        if(!post){invalid++;continue;}
        const k=postKey(post);if(unique.size<pr.limit||unique.has(k))unique.set(k,post);
      }
      st.scanned=unique.size;
      const ledger=(monthlyChanges[month]??={})[p]??={newPosts:0,observations:0,like:0,comment:0,share:0,view:0,likePairs:0,commentPairs:0,sharePairs:0,viewPairs:0};
      for(const post of unique.values()){const prior=store.get(postKey(post));recordObservation(ledger,prior,post);if(merge(store,post))st.added++;}
      st.status=unique.size?invalid>unique.size?'warning':'success':rows.length?'error':'warning';
      st.message=unique.size?'Quét '+unique.size+' bài · '+st.added+' bài mới'+(invalid?' · '+invalid+' dòng bỏ qua':''):rows.length?'Không có dòng hợp lệ; kiểm tra schema':'Không có kết quả trả về';
      if(unique.size||!rows.length)st.lastSuccessAt=now();
    }catch(e){st.status='error';st.message=e instanceof Error?e.message:'Lỗi chưa xác định';}
    finally{console.log(p+': '+st.status+' · '+st.message);await save(result());}
  }
  await save(result());
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await collect();
