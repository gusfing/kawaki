const assert=require('node:assert/strict');const fs=require('fs');const os=require('os');const path=require('path');const crypto=require('crypto');
const {getPublishedArticles}=require('../scripts/build-blog.js');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'kawaki-date-test-'));
const p=path.join(tmp,'lesson.md');
const old='2026-09-15T04:00:00.000Z', edit='2026-12-28T05:00:00.000Z', bump='2026-12-30T05:00:00.000Z';
const body='An original useful article.';
const digest=crypto.createHash('sha256').update(body).digest('hex');
const ledger={lesson:{published:old,modified:edit,bodySha256:digest}};
function put(content,date,updated){fs.writeFileSync(p,`---\nslug: lesson\ntitle: Lesson\nstatus: published\n${date?'date: '+date+'\n':''}${updated?'updated: '+updated+'\n':''}---\n\n${content}\n`)}
const read=()=>getPublishedArticles({contentDir:tmp,db:null,fallbackBlogs:[],dateLedger:ledger})[0];
try{
 put(body,bump,bump);
 for(const d of [new Date(2025,0,1),new Date(2026,11,29)]){fs.utimesSync(p,d,d);assert.equal(read().createdAt,old);assert.equal(read().updatedAt,edit)}
 put(body+' Meaningful update.',bump,undefined);assert.throws(read,/verified explicit updated date/);
 put(body+' Meaningful update.',bump,bump);assert.equal(read().createdAt,old);assert.equal(read().updatedAt,bump);
 put(body,undefined,undefined);assert.equal(read().createdAt,old);
 assert.throws(()=>getPublishedArticles({contentDir:tmp,db:null,fallbackBlogs:[],dateLedger:{}}),/no verified publication date/);
 const all=getPublishedArticles({db:null});const real=require('../data/blog-date-ledger.json');
 for(const a of all){assert.equal(a.createdAt,real[a.slug].published,a.slug);assert.equal(a.updatedAt,real[a.slug].modified,a.slug)}
 console.log('PASS: immutable dates, mtime invariance, no timestamp-only update, real edit requires explicit date, reject undated posts, '+all.length+' verified ledger records.');
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
