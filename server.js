const express=require('express');
const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const cookieParser=require('cookie-parser');
const admin=require('firebase-admin');
const app=express(),PORT=process.env.PORT||3000;
const COOKIE='anime_stream_session',SECRET=process.env.SESSION_SECRET;
app.use(express.json({limit:'1mb'}));app.use(cookieParser());
let firebaseReady=false;
try{if(process.env.FIREBASE_SERVICE_ACCOUNT){admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});firebaseReady=true;}}catch(e){console.error('Firebase Admin setup failed:',e.message);}
function equalSecret(a,b){const x=crypto.createHash('sha256').update(String(a)).digest(),y=crypto.createHash('sha256').update(String(b)).digest();return crypto.timingSafeEqual(x,y)&&String(a)===String(b);}
function adminToken(payload){const data=Buffer.from(JSON.stringify(payload)).toString('base64url');const sig=crypto.createHmac('sha256',SECRET).update(data).digest('base64url');return data+'.'+sig;}
function validAdmin(token){if(!token||!SECRET)return false;const p=token.split('.');if(p.length!==2)return false;const expected=crypto.createHmac('sha256',SECRET).update(p[0]).digest();let actual;try{actual=Buffer.from(p[1],'base64url')}catch{return false}if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return false;try{const d=JSON.parse(Buffer.from(p[0],'base64url').toString());return d.role==='admin'&&d.exp>Date.now()}catch{return false}}
function cookie(res,value,maxAge){res.cookie(COOKIE,value,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge});}
async function requireAccess(req,res,next){const token=req.cookies[COOKIE];if(validAdmin(token)){req.user={role:'admin'};return next()}if(!firebaseReady||!token)return res.status(401).json({error:'Please sign in first.'});try{const d=await admin.auth().verifySessionCookie(token,true);req.user={role:'user',uid:d.uid,email:d.email};next()}catch{return res.status(401).json({error:'Your session expired. Please sign in again.'})}}
app.post('/api/auth/session',async(req,res)=>{if(!firebaseReady)return res.status(503).json({error:'User sign-in is not configured yet. Firebase setup is required.'});const{idToken}=req.body||{};if(!idToken)return res.status(400).json({error:'Missing sign-in token.'});try{const d=await admin.auth().verifyIdToken(idToken);const s=await admin.auth().createSessionCookie(idToken,{expiresIn:5*24*60*60*1000});cookie(res,s,5*24*60*60*1000);res.json({ok:true,uid:d.uid})}catch{res.status(401).json({error:'Could not verify your sign-in.'})}});
app.post('/api/admin/login',(req,res)=>{if(!SECRET||!process.env.ADMIN_ID||!process.env.ADMIN_PASSWORD)return res.status(503).json({error:'Admin login is not configured on the server yet.'});const{id,password}=req.body||{};if(!equalSecret(id||'',process.env.ADMIN_ID)||!equalSecret(password||'',process.env.ADMIN_PASSWORD))return res.status(401).json({error:'Incorrect admin ID or password.'});cookie(res,adminToken({role:'admin',exp:Date.now()+8*60*60*1000}),8*60*60*1000);res.json({ok:true})});
app.post('/api/logout',(req,res)=>{res.clearCookie(COOKIE,{path:'/',sameSite:'lax',secure:process.env.NODE_ENV==='production'});res.json({ok:true})});
app.get('/library',requireAccess,(req,res)=>res.sendFile(path.join(__dirname,'views','library.html')));
app.get('/api/catalog',requireAccess,(req,res)=>{const root=path.join(__dirname,'videos');if(!fs.existsSync(root))return res.json([]);const catalog=[];for(const show of fs.readdirSync(root)){const sp=path.join(root,show);if(!fs.statSync(sp).isDirectory())continue;const seasons=[];for(const season of fs.readdirSync(sp)){const pp=path.join(sp,season);if(!fs.statSync(pp).isDirectory())continue;seasons.push({season,episodes:fs.readdirSync(pp).filter(f=>f.toLowerCase().endsWith('.mp4'))})}catalog.push({title:show,seasons})}res.json(catalog)});
app.get('/stream',requireAccess,(req,res)=>{const rel=req.query.file;if(typeof rel!=='string'||!rel||rel.includes('..')||path.isAbsolute(rel))return res.status(400).send('Invalid file path');const root=path.resolve(__dirname,'videos'),file=path.resolve(root,rel);if(!file.startsWith(root+path.sep))return res.status(400).send('Invalid file path');res.sendFile(file)});
app.use(express.static(path.join(__dirname,'public')));
app.listen(PORT,()=>console.log('Server running on port '+PORT));
