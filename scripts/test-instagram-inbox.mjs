import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {validSignature,extractMessages} from '../netlify/functions/instagram-webhook.mjs';

const payload={object:'instagram',entry:[{id:'100',messaging:[{sender:{id:'200'},recipient:{id:'100'},timestamp:123,message:{mid:'m1',text:'Reporte de prueba',attachments:[{type:'image',payload:{url:'https://example.com/test.jpg'}}]}}]}]};
test('validates signature over exact request bytes',()=>{
 const raw=Buffer.from(JSON.stringify(payload)), sig='sha256='+crypto.createHmac('sha256','test-secret').update(raw).digest('hex');
 assert.equal(validSignature(raw,sig,'test-secret'),true);
 assert.equal(validSignature(Buffer.from('changed'),sig,'test-secret'),false);
 assert.equal(validSignature(raw,sig,'wrong-secret'),false);
 assert.equal(validSignature(raw,null,'test-secret'),false);
});
test('extracts messages and generates stable id for replay',()=>{
 const [a]=extractMessages(payload,'100');
 assert.equal(a.text,'Reporte de prueba'); assert.equal(a.attachments.length,1);
 assert.equal(a.id,extractMessages(payload,'100')[0].id);
 assert.deepEqual(extractMessages(payload,'999'),[]);
});
test('ignores echo, invalid account, and unsafe URLs',()=>{
 const p=structuredClone(payload); p.entry[0].messaging[0].message.is_echo=true;
 assert.deepEqual(extractMessages(p,'100'),[]);
 delete p.entry[0].messaging[0].message.is_echo;
 p.entry[0].messaging[0].message.attachments[0].payload.url='http://example.com/a';
 assert.deepEqual(extractMessages(p,'100')[0].attachments,[]);
});
