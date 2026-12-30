const assert=require('node:assert/strict');
const fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto');
const {getPublishedArticles,articleEditorialDigest,recordEditorialUpdate}=require('../scripts/build-blog.js');
const {formatBlogRow}=require('../lib/db-api-handler.js');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'kawaki-date-test-'));
const p=path.join(tmp,'lesson.md');
const old='2026-09-15T04:00:00.000Z',edit='2026-12-28T05:00:00.000Z',bump='2026-12-30T05:00:00.000Z',later='2026-12-31T05:00:00.000Z';
const body='An original useful article.';
function put(content,date,updated,title='Lesson'){
  fs.writeFileSync(p,`---\nslug: lesson\ntitle: ${title}\nstatus: published\n${date?'date: '+date+'\n':''}${updated?'updated: '+updated+'\n':''}---\n\n${content}\n`);
}
const opts={contentDir:tmp,db:null,fallbackBlogs:[]};
const raw=()=>getPublishedArticles({...opts,dateLedger:{}})[0];
const digest=content=>crypto.createHash('sha256').update(content).digest('hex');
let ledger={};
const read=()=>getPublishedArticles({...opts,dateLedger:ledger})[0];
try{
 put(body,old,edit);
 ledger.lesson={published:old,modified:edit,bodySha256:digest(body),editorialSha256:articleEditorialDigest(raw()),evidence:'Verified original'};
 const original={...ledger.lesson};
 put(body,bump,bump);
 for(const d of [new Date(2025,0,1),new Date(2026,11,29)]){
  fs.utimesSync(p,d,d);assert.equal(read().createdAt,old);assert.equal(read().updatedAt,edit);
 }
 put(body+' Meaningful update.',old,bump);
 assert.throws(read,/changed article.*verified explicit updated date/);
 ledger.lesson=recordEditorialUpdate(ledger.lesson,raw(),bump,'Verified body correction');
 assert.equal(read().createdAt,old);assert.equal(read().updatedAt,bump);
 put(body+' A second edit.',old,bump);
 assert.throws(read,/changed article/);
 assert.throws(()=>recordEditorialUpdate(ledger.lesson,raw(),bump,'bad repeated date'),/verified newer/);
 put(body+' Meaningful update.',old,later,'New visible title');
 assert.throws(read,/changed article/);
 ledger.lesson=recordEditorialUpdate(ledger.lesson,raw(),later,'Verified visible title correction');
 assert.equal(read().updatedAt,later);assert.equal(read().title,'New visible title');
 assert.throws(()=>recordEditorialUpdate(ledger.lesson,raw(),'2027-01-02T00:00:00.000Z','date only'),/new digest/);
 put(body,undefined,undefined);ledger.lesson=original;assert.equal(read().createdAt,old);
 assert.throws(raw,/no verified publication date/);
 put(body,old,'not-a-date');assert.throws(read,/invalid modification date/);
 assert.throws(()=>formatBlogRow({created_at:'not-a-date'}),/Invalid persisted blog date/);
 // Ledgered DB/fallback content changes must not silently retain an old edited date.
 fs.unlinkSync(p);
 const dbEntry={slug:'db-post',title:'Database Article',content:body,createdAt:old,updatedAt:edit,status:'published'};
 let dbLedger={'db-post':{published:old,modified:edit,editorialSha256:articleEditorialDigest(dbEntry),bodySha256:digest(body),evidence:'Verified existing DB article'}};
 const dbRead=(record)=>getPublishedArticles({...opts,fallbackBlogs:[record],dateLedger:dbLedger})[0];
 assert.equal(dbRead(dbEntry).updatedAt,edit);
 const dbEdited={...dbEntry,content:body+' Real database edit',updatedAt:bump};
 assert.throws(()=>dbRead(dbEdited),/changed article/);
 dbLedger['db-post']=recordEditorialUpdate(dbLedger['db-post'],dbEdited,bump,'Verified database correction');
 assert.equal(dbRead(dbEdited).updatedAt,bump);
 // Newly scheduled posts can load with an actual explicit date; old accepted entries never drift.
 put(body,old,old);assert.equal(raw().createdAt,old);
 const all=getPublishedArticles(), offline=getPublishedArticles({db:null}), real=require('../data/blog-date-ledger.json');
 for(const a of [...all,...offline]){if(real[a.slug]){assert.equal(a.createdAt,real[a.slug].published,a.slug);assert.equal(a.updatedAt,real[a.slug].modified,a.slug);assert.ok([real[a.slug].editorialSha256,real[a.slug].alternateEditorialSha256].includes(articleEditorialDigest(a)),a.slug)}else assert.ok(a.createdAt,a.slug)}
 const oldVariant={...dbEntry,title:'Known historic fallback title'};
 const variantLedger={...dbLedger['db-post'],alternateEditorialSha256:articleEditorialDigest(oldVariant)};
 const replacement={...dbEdited,title:'Another verified actual title'};
 const replacementLedger=recordEditorialUpdate(variantLedger,replacement,later,'Verified current editorial change');
 assert.equal(replacementLedger.alternateEditorialSha256,undefined);
 assert.throws(()=>recordEditorialUpdate(variantLedger,oldVariant,later,'fallback is not an edit'),/new digest/);
 console.log('PASS: immutable publication, mtime invariance, timestamp-only no-op, rejected unrecorded and repeated-date edits, visible metadata and database edits, invalid dates, and '+all.length+' published article records.');
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
