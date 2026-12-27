import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, listSlots, book, cancel, SERVICES, BookingError } from './booking.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
const webRoot=fileURLToPath(new URL('../public/',import.meta.url));
const json=(res:ServerResponse,status:number,data:unknown)=>{
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));
};
async function readJSON(req:IncomingMessage){
  if(!req.headers['content-type']?.startsWith('application/json'))throw new BookingError(415,'Send JSON.');
  let chunks:Buffer[]=[],size=0;
  for await(const chunk of req){size+=chunk.length;if(size>4096)throw new BookingError(413,'Request too large.');chunks.push(Buffer.from(chunk));}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new BookingError(400,'Invalid JSON.')}
}
export function createBookingServer(path=':memory:'){
  const db=openDatabase(path);
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url||'/','http://localhost');
    try {
      if(req.method==='GET'&&url.pathname==='/api/services')return json(res,200,{services:SERVICES});
      if(req.method==='GET'&&url.pathname==='/api/slots')return json(res,200,{slots:listSlots(db,url.searchParams.get('date'))});
      if(req.method==='POST'&&url.pathname==='/api/bookings')return json(res,201,book(db,await readJSON(req)));
      if(req.method==='POST'&&url.pathname==='/api/cancel'){
        const body=await readJSON(req);return json(res,200,cancel(db,body?.id,body?.cancelCode));
      }
      const allowed:Record<string,[string,string]>={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','application/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
      const file=allowed[url.pathname];
      if(req.method==='GET'&&file){
        res.writeHead(200,{'Content-Type':file[1],'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'"});return res.end(readFileSync(resolve(webRoot,file[0])));
      }
      return json(res,404,{error:'Not found.'});
    } catch(error) {
      if(error instanceof BookingError)return json(res,error.status,{error:error.message});
      console.error('Unexpected server error');return json(res,500,{error:'Unexpected error.'});
    }
  });
  server.on('close',()=>db.close());
  return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const database=process.env.BOOKING_DB||resolve('data/demo.sqlite');
  mkdirSync(dirname(database),{recursive:true});
  const port=Number(process.env.PORT||3000);
  createBookingServer(database).listen(port,'127.0.0.1',()=>console.log('Booking demo: http://127.0.0.1:'+port));
}
