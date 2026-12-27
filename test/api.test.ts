import { test } from 'node:test';
import assert from 'node:assert/strict';
import {createBookingServer} from '../src/server.ts';
import type {AddressInfo} from 'node:net';
const sample={date:'2027-01-05',time:'09:00',service:'intro',name:'Example Visitor'};
test('API: slots, atomic booking, conflict, privacy and cancellation',async()=>{
 const server=createBookingServer();
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 const post=(path:string,body:unknown)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 try {
   let response=await fetch(base+'/');assert.equal(response.status,200);assert.match(await response.text(),/ClearSlot/);
   response=await fetch(base+'/app.js');assert.equal(response.status,200);assert.match(await response.text(),/loadSlots/);
   response=await fetch(base+'/style.css');assert.equal(response.status,200);
   response=await fetch(base+'/api/slots?date=2027-01-05');
   assert.equal(response.status,200);assert.equal((await response.json()).slots[0].available,true);
   let attempts=await Promise.all([post('/api/bookings',sample),post('/api/bookings',sample)]);
   assert.deepEqual(attempts.map(x=>x.status).sort(),[201,409]);
   const success=await attempts.find(x=>x.status===201)!.json();
   response=await fetch(base+'/api/slots?date=2027-01-05');const slots=await response.json();
   assert.equal(slots.slots[0].available,false);assert.equal(JSON.stringify(slots).includes('Example Visitor'),false);assert.equal(JSON.stringify(slots).includes(success.cancelCode),false);
   assert.equal((await post('/api/cancel',{id:success.id,cancelCode:'wrong'})).status,404);
   assert.equal((await post('/api/cancel',{id:success.id,cancelCode:success.cancelCode})).status,200);
   response=await fetch(base+'/api/slots?date=2027-01-05');assert.equal((await response.json()).slots[0].available,true);
   assert.equal((await post('/api/bookings',sample)).status,201);
   assert.equal((await post('/api/bookings',{...sample,date:'2027-02-31'})).status,400);
   assert.equal((await post('/api/bookings',{...sample,service:'unknown'})).status,400);
   assert.equal((await post('/api/bookings',{...sample,time:'07:00'})).status,400);
   assert.equal((await post('/api/bookings',{...sample,name:' '})).status,400);
   assert.equal((await fetch(base+'/api/slots?date=invalid')).status,400);
   assert.equal((await fetch(base+'/unknown')).status,404);
 }finally{await new Promise<void>((resolve,reject)=>server.close(err=>err?reject(err):resolve()))}
});
