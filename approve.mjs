import fs from 'node:fs';
import {createDecipheriv,createCipheriv,createECDH,createHash,pbkdf2Sync,randomBytes} from 'node:crypto';
function decrypt(key,iv,body){
 const d=createDecipheriv('aes-256-gcm',key,iv);d.setAuthTag(body.subarray(-16));return Buffer.concat([d.update(body.subarray(0,-16)),d.final()]);
}
function validB64(v,len){if(typeof v!=='string')throw Error('Invalid request format');v=v.replace(/\s+/g,'');const b=Buffer.from(v,'base64');if(b.length!==len||b.toString('base64')!==v)throw Error('Invalid request format');return b}
function fail(s){console.error(s);process.exit(1)}
let ck,kek,pwk;
try{
 const event=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
 const owner=(event.repository?.owner?.login||'').toLowerCase();
 if(!owner||String(process.env.GITHUB_ACTOR||'').toLowerCase()!==owner)fail('Only the repository owner can approve.');
 let request;
 if(process.env.GITHUB_EVENT_NAME==='issues'){
  if(event.action!=='labeled'||event.label?.name!=='approved'||String(event.sender?.login||'').toLowerCase()!==owner)fail('Not an owner-approved issue.');
  const matches=[...(event.issue?.body||'').matchAll(/^ETU-REQUEST:\s*([A-Za-z0-9+/=]+)\s*$/gm)];
  if(matches.length!==1)fail('Issue must contain exactly one ETU-REQUEST line.');
  request=matches[0][1]
 }else if(process.env.GITHUB_EVENT_NAME==='workflow_dispatch')request=event.inputs?.request_code;
 else fail('Unsupported event.');
 const pub=validB64(request,65);
 const eph=createECDH('prime256v1');eph.generateKeys();kek=eph.computeSecret(pub);
 if(pub[0]!==4||kek.length!==32)fail('Invalid P-256 public key.');
 const id=createHash('sha256').update(pub).digest('hex').slice(0,32);
 const target='licenses/'+id+'.json';
 if(fs.existsSync(target)){console.log('Already approved: '+id);process.exit(0)}
 const A=validB64(process.env.ETU_ADMIN_KEY,76);
 const password=process.env.ETU_ADMIN_PASSWORD;
 if(!password)fail('Set both repository secrets first.');
 pwk=pbkdf2Sync(password,A.subarray(0,16),600000,32,'sha256');
 try{ck=decrypt(pwk,A.subarray(16,28),A.subarray(28))}catch{fail('Admin password or encrypted key is incorrect.')}
 if(ck.length!==32)fail('Invalid content key.');
 const D=fs.readFileSync('docs/index.html','utf8').match(/const D="([A-Za-z0-9+/=]+)", VERSION=/)?.[1];
 if(!D)fail('Encrypted application not found.');
 const payload=Buffer.from(D,'base64');
 try{const check=decrypt(ck,payload.subarray(0,12),payload.subarray(12));check.fill(0)}catch{fail('Encrypted application and admin key do not match.')}
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',kek,iv),w=Buffer.concat([c.update(ck),c.final(),c.getAuthTag()]);
 const code=Buffer.concat([eph.getPublicKey(),iv,w]).toString('base64');
 fs.mkdirSync('licenses',{recursive:true});fs.writeFileSync(target,JSON.stringify({id,code,approved_at:new Date().toISOString()})+'\n',{flag:'wx'});
 console.log('License issued: '+id);
}catch(e){fail('Approval failed: invalid input or configuration.')}
finally{ck?.fill(0);kek?.fill(0);pwk?.fill(0)}
