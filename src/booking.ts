import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createHash, randomUUID } from 'node:crypto';

export const SERVICES = [
  {id: 'intro', name: 'Introductory consultation', duration: 30},
  {id: 'followup', name: 'Follow-up appointment', duration: 30},
] as const;
export const SLOT_TIMES = ['09:00','09:30','10:00','10:30','14:00','14:30','15:00','15:30'];
export type Service = typeof SERVICES[number]['id'];
export class BookingError extends Error {
  status: number;
  constructor(status: number,message: string){super(message);this.status=status;}
}
const clean=(x: unknown,max:number)=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=max?x.trim():null;
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
function validDate(d:unknown):d is string {
  if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;
  const date=new Date(d+'T12:00:00Z');return !Number.isNaN(date.valueOf())&&date.toISOString().slice(0,10)===d;
}
function validateSlot(date:unknown,time:unknown){
  if(!validDate(date)||typeof time!=='string'||!SLOT_TIMES.includes(time))throw new BookingError(400,'Choose a valid date and time.');
}
export function openDatabase(path=':memory:'){
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2000;
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY, appointment_date TEXT NOT NULL, appointment_time TEXT NOT NULL,
      service TEXT NOT NULL CHECK(service IN ('intro','followup')),
      display_name TEXT NOT NULL, cancel_hash TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('active','cancelled')) DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE UNIQUE INDEX IF NOT EXISTS active_slot ON bookings(appointment_date,appointment_time) WHERE status='active';`);
  return db;
}
export function listSlots(db:DatabaseSync,date:unknown){
  if(!validDate(date))throw new BookingError(400,'Choose a valid date.');
  const rows=db.prepare("SELECT appointment_time FROM bookings WHERE appointment_date=? AND status='active'").all(date);
  const busy=new Set(rows.map(x=>x.appointment_time));
  return SLOT_TIMES.map(time=>({time,available:!busy.has(time)}));
}
export function book(db:DatabaseSync,input:unknown){
  if(!input||typeof input!=='object')throw new BookingError(400,'Invalid request.');
  const {date,time,service,name}=input as Record<string,unknown>;
  validateSlot(date,time);
  const normalized=clean(name,60);
  if(!normalized||!SERVICES.some(s=>s.id===service))throw new BookingError(400,'Choose a service and enter a demo name.');
  const id=randomUUID(),code=randomBytes(18).toString('base64url');
  // The partial unique index enforces single occupancy even between concurrent requests.
  try{
    db.prepare('INSERT INTO bookings(id,appointment_date,appointment_time,service,display_name,cancel_hash) VALUES(?,?,?,?,?,?)').run(id,date as string,time as string,service as string,normalized,hash(code));
  }catch(e){
    if(e instanceof Error&&/UNIQUE constraint failed/.test(e.message))throw new BookingError(409,'This slot was just booked. Choose another.');
    throw e;
  }
  return {id,date,time,service,name:normalized,cancelCode:code};
}
export function cancel(db:DatabaseSync,id:unknown,code:unknown){
  if(typeof id!=='string'||typeof code!=='string'||code.length>100)throw new BookingError(400,'Invalid cancellation.');
  const row=db.prepare("UPDATE bookings SET status='cancelled' WHERE id=? AND cancel_hash=? AND status='active'").run(id,hash(code));
  if(row.changes!==1)throw new BookingError(404,'Booking or cancellation code not found.');
  return {cancelled:true};
}
