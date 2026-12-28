import test from 'node:test';
import assert from 'node:assert/strict';
import {normalize,makeInput,merge,pricingLimit,count,link,recordObservation,postKey} from './collect.mjs';
test('YouTube: preserve video ID, no author, null unavailable share',()=>{
 const p=normalize('youtube',{id:'test-video',url:'https://www.youtube.com/watch?v=test-video&si=abc',date:'2026-12-01T00:00:00Z',viewCount:100,likes:12,commentsCount:3,channelName:'Example'});
 assert.deepEqual(p,{platform:'youtube',id:'test-video',link:'https://www.youtube.com/watch?v=test-video',publishedAt:'2026-12-01T00:00:00.000Z',like:12,comment:3,share:null,view:100});
});
test('six input schemas and limit',()=>{
 for(const [p,k] of [['facebook',['TrangPhap']],['tiktok',['TrangPhap']],['threads',['#TrangPhap','庄法']],['weibo',['庄法']],['xiaohongshu',['庄法']],['youtube',['Trang Pháp']]])assert.ok(makeInput(p,k,20));
 const y=makeInput('youtube',['Trang Pháp'],20);assert.equal(y.maxResults+y.maxResultsShorts,20);
 assert.equal(makeInput('threads',['a','b'],20).maxPosts,10);
});
test('unique platform/id and latest counts without summing',()=>{
 const m=new Map();const a=normalize('tiktok',{id:'a',webVideoUrl:'https://www.tiktok.com/@a/video/123',diggCount:10,playCount:100});
 assert.equal(merge(m,a),true);assert.equal(merge(m,{...a,like:5,view:null}),false);
 assert.equal(m.size,1);assert.equal(m.get('tiktok:a').like,5);assert.equal(m.get('tiktok:a').view,100);
 assert.equal(merge(m,{...a,platform:'facebook'}),true);
});
test('price guard',()=>{
 assert.equal(pricingLimit({pricingModel:'PRICE_PER_DATASET_ITEM',pricePerUnitUsd:.005},20,.05).limit,10);
 assert.throws(()=>pricingLimit({pricingModel:'FLAT_PRICE_PER_MONTH'},20,.05));
 assert.throws(()=>pricingLimit({pricingModel:'PAY_PER_EVENT',minimalMaxTotalChargeUsd:.1},20,.05));
});
test('unknown and unsafe links',()=>{assert.equal(count(null),null);assert.equal(count('2.5万'),25000);assert.equal(count(0),0);assert.equal(link('youtube','javascript:alert(1)'),null);assert.equal(link('youtube','https://youtube.com.evil.test/'),null);});
test('five other actor adapters',()=>{
 const fixtures={facebook:{postId:'f',url:'https://facebook.com/posts/1',likesCount:4},tiktok:{id:'t',webVideoUrl:'https://tiktok.com/@a/video/2',diggCount:4},threads:{postId:'th',url:'https://threads.com/@a/post/3',likeCount:4},weibo:{kind:'post',id:'w',url:'https://weibo.com/1/4',metrics:{likes:4}},xiaohongshu:{kind:'note',id:'x',url:'https://xiaohongshu.com/explore/5',metrics:{likes:4}}};for(const [k,r] of Object.entries(fixtures)){const post=normalize(k,r);assert.equal(post.like,4);assert.equal(Object.keys(post).length,8);}
});

test('Facebook raw Reel result uses permalink and play count',()=>{
 const p=normalize('facebook',{id:'123',permalink_url:'https://www.facebook.com/reel/123/',play_count:1234});
 assert.equal(p.link,'https://www.facebook.com/reel/123/');assert.equal(p.view,1234);assert.equal(p.like,null);assert.equal(p.publishedAt,null);
});

test('Threads new actor gets views, and old/new IDs dedupe via shortcode',()=>{
 const input=makeInput('threads',['#TrangPhap','庄法'],20);assert.equal(input.includeViews,true);assert.equal(input.maxPosts,10);
 const a=normalize('threads',{postId:'123',url:'https://threads.net/@a/post/ABC',likeCount:4});
 const b=normalize('threads',{postCode:'ABC',postUrl:'https://threads.com/@a/post/ABC',viewCount:100,likeCount:6});
 const store=new Map();assert.equal(merge(store,a),true);assert.equal(merge(store,b),false);assert.equal(store.size,1);assert.equal(store.get(postKey(b)).view,100);
});
test('monthly observed changes exclude newly discovered counts and missing baseline',()=>{
 const l={newPosts:0,observations:0,like:0,comment:0,share:0,view:0,likePairs:0,commentPairs:0,sharePairs:0,viewPairs:0};
 recordObservation(l,null,{like:500,view:9000});recordObservation(l,{like:500,view:null},{like:520,view:10000});recordObservation(l,{like:520,view:10000},{like:518,view:10200});
 assert.equal(l.newPosts,1);assert.equal(l.like,18);assert.equal(l.view,200);assert.equal(l.viewPairs,1);assert.equal(l.observations,3);
});
