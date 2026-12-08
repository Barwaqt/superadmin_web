'use client';
import PasswordInput from '../components/password-input';
import Image from 'next/image';
import {VendorCategoryField,VendorPayoutFields,payoutDraft,type VendorCategoryChoice} from '../components/vendor-onboarding-fields';
import {VendorLocationFields} from '../components/vendor-location-fields';
import {UploadField} from '../components/upload-field';
import type {VendorPayout} from '../components/commerce-client';
import {useEffect,useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import {authRequest} from '../components/auth-client';
import {useAdminUser} from '../components/admin-session';
import {Icon} from '../components/ui';
import {HomepageEditor} from './homepage';
import {BrandLoader} from '../components/brand-loader';
import {ErrorState} from '../components/error-state';
import {api,useApi,money,type Vendor,type Staff,type StaffPage,type Report,type Shift,type VendorOrder,type OrderDetail,type AuditLog,type Notice} from '../components/commerce-client';

function State({loading,error,retry}:{loading:boolean;error:string;retry:()=>void}){return loading?<BrandLoader label="Loading…"/>:error?<ErrorState variant="panel" message={error} onRetry={retry}/>:null;}
const slugify=(v:string)=>v.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,180);
// Business names with no Latin characters would slugify to an empty string.
const autoSlug=(v:string)=>slugify(v)||(v.trim()?`vendor-${Date.now().toString(36).slice(-6)}`:'');
const orderLabels:Record<string,string>={NEW:'New',PREPARING:'Preparing',READY:'Ready',ASSIGNED:'Assigned',PICKED_UP:'Picked up',DELIVERED:'Delivered',FAILED:'Failed',CANCELLED:'Cancelled',RETURNED:'Returned'};
const statusClass=(v:string)=>v.toLowerCase().replaceAll('_','-');

/* ----------------------------- Analytics ----------------------------- */
export function Analytics(){
 const report=useApi<Report>('/admin/reports');
 const vendors=useApi<Vendor[]>('/admin/vendors?limit=100');
 const shifts=useApi<Shift[]>('/rider/shifts');
 const audits=useApi<AuditLog[]>('/admin/audit-logs');
 const r=report.data, sums=r?.delivered._sum;
 const approved=vendors.data?.filter(v=>v.status==='APPROVED').length||0;
 const suspended=vendors.data?.filter(v=>v.status==='SUSPENDED').length||0;
 const onShift=shifts.data?.filter(s=>['AVAILABLE','BUSY','BREAK'].includes(s.status)&&!s.endedAt).length||0;
 return <div className="dashboard-columns"><div className="main-column">
  <section className="panel"><div className="panel-heading"><h2><Icon name="chart"/>Platform Analytics</h2><button onClick={report.reload}>Refresh</button></div><State loading={report.loading} error={report.error} retry={report.reload}/>{r&&<div className="stats">
   {([['Total Orders',String(r.orders._count),'All time','orders'],['Order Value',money(r.orders._sum.totalMinor||0),'Checkout gross','wallet'],['Delivered Orders',String(r.delivered._count),'Completed children','check'],['Delivered Gross',money(sums?.subtotalMinor||0),'Item subtotal','box'],['Platform Commission',money(sums?.commissionMinor||0),'Delivered orders','chart']] as [string,string,string,string][]).map(([title,value,trend,icon],i)=><article key={title} className={`stat stat-${i}`}><div><span>{title}</span><span className="stat-icon"><Icon name={icon} size={17}/></span></div><b>{value}</b><small>⌁ {trend}</small></article>)}
  </div>}</section>{r&&<section className="panel" style={{marginTop:20}}><h2><Icon name="wallet"/>Cash & Settlements</h2><dl className="settlement">{([['Verified bank / wallet receipts',money(r.transfersReceivedMinor||0)],['Total platform receipts',money(r.platformCollectedMinor||0)],['COD Collected (Delivered)',money(sums?.codCollectedMinor||0)],['COD Remitted by Riders',money(r.codRemittedMinor)],['COD Outstanding',money(r.codOutstandingMinor)],['Settlements Paid',money(r.settlementsPaidMinor)],['Refunds Recorded',money(r.refundsMinor)],['Vendor Payable (Delivered)',money(sums?.payableMinor||0)]] as [string,string][]).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><div className="net">Outstanding COD<b>{money(r.codOutstandingMinor)}</b></div></section>}
  <section className="panel" style={{marginTop:22}}><div className="panel-heading"><h2><Icon name="lock"/>Recent Audit Activity</h2><button onClick={audits.reload}>Refresh</button></div><State loading={audits.loading} error={audits.error} retry={audits.reload}/><div className="table-scroll"><table><thead><tr>{['Action','Entity','Actor','When'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{audits.data?.slice(0,8).map(a=><tr key={a.id}><td><b>{a.action}</b></td><td className="muted">{a.entityId}</td><td className="muted">{a.actorId}</td><td className="muted">{new Date(a.createdAt).toLocaleString()}</td></tr>)}</tbody></table>{!audits.loading&&!audits.data?.length&&<p className="empty">No audit entries yet.</p>}</div></section>
 </div><div className="right-column">
  <section className="panel"><h2><Icon name="store"/>Registered Vendors</h2><div className="balance"><span className="icon-tile"><Icon name="store"/></span><div><small>Total registered</small><b>{vendors.data?.length||0}</b></div></div><dl className="settlement"><div><dt>Approved</dt><dd>{approved}</dd></div><div><dt>Suspended</dt><dd>{suspended}</dd></div></dl><State loading={vendors.loading} error={vendors.error} retry={vendors.reload}/></section>
  <section className="panel"><h2><Icon name="truck"/>Delivery Riders</h2><div className="balance"><span className="icon-tile"><Icon name="truck"/></span><div><small>Currently on shift</small><b>{onShift}</b></div></div><dl className="settlement"><div><dt>Shifts recorded</dt><dd>{shifts.data?.length||0}</dd></div><div><dt>Available</dt><dd>{shifts.data?.filter(s=>s.status==='AVAILABLE'&&!s.endedAt).length||0}</dd></div><div><dt>Busy</dt><dd>{shifts.data?.filter(s=>s.status==='BUSY'&&!s.endedAt).length||0}</dd></div></dl><State loading={shifts.loading} error={shifts.error} retry={shifts.reload}/></section>
 </div></div>;
}

/* ------------------------------ Vendors ------------------------------ */
type VendorDraft={email:string;password:string;phone:string;firstName:string;lastName:string;name:string;slug:string;logo:string;coverImage:string;businessType?:string;description:string;city:string;zone:string;address:string;categories:VendorCategoryChoice;bankDetails:VendorPayout};
const emptyVendor:VendorDraft={email:'',password:'',phone:'',firstName:'',lastName:'',name:'',slug:'',logo:'',coverImage:'',description:'',city:'',zone:'',address:'',categories:{categoryIds:[],commissionBps:0,commissionCustom:false},bankDetails:payoutDraft()};
function ShopLogoField({logo,onChange}:{logo?:string|null;onChange:(url:string)=>void}){
 return <div style={{display:'flex',alignItems:'end',gap:14,flexWrap:'wrap',margin:'0 0 14px',padding:'12px',border:'1px solid #e5eaf0',borderRadius:8,background:'#f8fafc'}}>
  <span style={{display:'grid',placeItems:'center',width:60,height:60,borderRadius:10,background:'#fff',border:'1px solid #e5eaf0',overflow:'hidden',flex:'0 0 auto'}}>
   {logo?<Image src={logo} unoptimized alt="Shop logo" width={60} height={60} style={{width:'100%',height:'100%',objectFit:'contain'}}/>:<span className="muted" style={{fontSize:10}}>No logo</span>}
  </span>
  <div style={{flex:1,minWidth:180}}><b style={{display:'block',fontSize:12,marginBottom:6}}>Shop logo</b><UploadField kind="IMAGE" onUploaded={onChange}/><small className="muted">Shown beside the shop name on the storefront.</small></div>
  {logo&&<button type="button" className="mini-button" onClick={()=>onChange('')}>Remove</button>}
 </div>;
}
function ShopCoverField({coverImage,onChange}:{coverImage?:string|null;onChange:(url:string)=>void}){
 return <div style={{display:'flex',alignItems:'end',gap:14,flexWrap:'wrap',margin:'0 0 14px',padding:'12px',border:'1px solid #e5eaf0',borderRadius:8,background:'#f8fafc'}}>
  <span style={{display:'grid',placeItems:'center',width:180,height:72,borderRadius:10,background:'#fff',border:'1px solid #e5eaf0',overflow:'hidden',flex:'0 0 auto'}}>
   {coverImage?<Image src={coverImage} unoptimized alt="Shop cover" width={180} height={72} style={{width:'100%',height:'100%',objectFit:'cover'}}/>:<span className="muted" style={{fontSize:10}}>No cover</span>}
  </span>
  <div style={{flex:1,minWidth:180}}><b style={{display:'block',fontSize:12,marginBottom:6}}>Cover image</b><UploadField kind="IMAGE" onUploaded={onChange}/><small className="muted">Wide banner at the top of the storefront page. A wide 16:6 image works best.</small></div>
  {coverImage&&<button type="button" className="mini-button" onClick={()=>onChange('')}>Remove</button>}
 </div>;
}
export function Vendors(){
 const [editing,setEditing]=useState<Vendor|null>(null);
 const [editCategory,setEditCategory]=useState<VendorCategoryChoice>({categoryIds:[],commissionBps:0,commissionCustom:false});
 const [newPassword,setNewPassword]=useState('');
 async function saveServiceArea(e:React.FormEvent){e.preventDefault();if(!editing)return;setBusy(true);setMessage('');try{await api('/admin/vendors/'+editing.id,'PATCH',{name:editing.name,slug:editing.slug,logo:editing.logo||null,coverImage:editing.coverImage||null,description:editing.description,city:editing.city,zone:editing.zone,address:editing.address,status:editing.status,...(editCategory.categoryIds.length?{categoryIds:editCategory.categoryIds}:{}),commissionBps:editCategory.commissionBps,categoryCommissions:editCategory.categoryCommissions,bankDetails:payoutDraft(editing.bankDetails),...(editing.owner?{owner:{firstName:editing.owner.firstName,lastName:editing.owner.lastName,email:editing.owner.email,phone:editing.owner.phone||null,...(newPassword?{password:newPassword}:{})}}:{})});setEditing(null);list.reload();setNewPassword('');setMessage('Vendor information updated.');}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}

 const [page,setPage]=useState(1);
 const [searchInput,setSearchInput]=useState('');
 const [search,setSearch]=useState('');
 const [statusFilter,setStatusFilter]=useState('');
 const [creating,setCreating]=useState(false);
 const [created,setCreated]=useState<{name:string;slug:string;email:string;password:string}|null>(null);
 const [copyMessage,setCopyMessage]=useState('');
 const [draft,setDraft]=useState<VendorDraft>(emptyVendor);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 useEffect(()=>{const t=setTimeout(()=>{setSearch(searchInput);setPage(1);},350);return()=>clearTimeout(t);},[searchInput]);
 const params=new URLSearchParams({limit:'20',page:String(page)});
 if(search)params.set('search',search);
 if(statusFilter)params.set('status',statusFilter);
 const list=useApi<Vendor[]>('/admin/vendors?'+params.toString());
 const rows=list.data||[];
 async function toggle(v:Vendor){setBusy(true);setMessage('');try{await api('/admin/vendors/'+v.id,'PATCH',{status:v.status==='APPROVED'?'SUSPENDED':'APPROVED'});list.reload();setMessage(v.status==='APPROVED'?`${v.name} suspended.`:`${v.name} approved.`);}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}
 async function commission(v:Vendor){const input=prompt(`Commission percent for ${v.name} (0–100)`,String(v.commissionBps/100));if(input===null)return;const percent=Number(input);if(!Number.isFinite(percent)||percent<0||percent>100){setMessage('Enter a commission percent between 0 and 100.');return;}setBusy(true);setMessage('');try{await api('/admin/vendors/'+v.id,'PATCH',{commissionBps:Math.round(percent*100)});list.reload();setMessage(`${v.name} commission updated to ${percent}%.`);}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setMessage('');try{const slug=draft.slug||autoSlug(draft.name);await api('/admin/vendors','POST',{email:draft.email,password:draft.password,phone:draft.phone,firstName:draft.firstName,...(draft.lastName?{lastName:draft.lastName}:{}),name:draft.name,slug,logo:draft.logo||null,coverImage:draft.coverImage||null,...(draft.description?{description:draft.description}:{}),city:draft.city,zone:draft.zone,address:draft.address,categoryIds:draft.categories.categoryIds,commissionBps:draft.categories.commissionBps,categoryCommissions:draft.categories.categoryCommissions,bankDetails:draft.bankDetails});setCreated({name:draft.name,slug,email:draft.email,password:draft.password});setDraft(emptyVendor);setPage(1);setSearchInput('');setSearch('');setStatusFilter('');list.reload();setMessage('Vendor registered and approved. Share the credentials shown with the vendor.');}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}
 function closeCreate(){if(busy)return;setCreating(false);setCreated(null);setCopyMessage('');setDraft(emptyVendor);}
 async function copyCredentials(){if(!created)return;try{await navigator.clipboard.writeText(`Barwaqt vendor sign-in\nEmail: ${created.email}\nTemporary password: ${created.password}\nStore slug: ${created.slug}`);setCopyMessage('Credentials copied.');}catch{setCopyMessage('Copy failed. Select the details above and copy them manually.');}}
 return <section className="panel"><div className="panel-heading"><h2><Icon name="store"/>Vendor Registrations</h2><button className="primary" onClick={()=>{setDraft(emptyVendor);setCreated(null);setCopyMessage('');setMessage('');setCreating(true);}}>Add vendor</button></div><div className="filter-row"><input aria-label="Search vendors" placeholder="Search vendor name" value={searchInput} onChange={e=>setSearchInput(e.target.value)}/><select aria-label="Vendor status" value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPage(1);}}><option value="">All statuses</option><option value="APPROVED">Approved</option><option value="SUSPENDED">Suspended</option></select><button onClick={list.reload}>Refresh</button></div><p role="status">{message}</p><State loading={list.loading} error={list.error} retry={list.reload}/><div className="table-scroll"><table><thead><tr>{['Vendor','Owner account','Categories','Location','Registered','Commission','Status','Actions'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map(v=><tr key={v.id}><td><b>{v.name}</b><div className="muted">/{v.slug}</div></td><td className="muted">{v.owner?<>{v.owner.firstName} {v.owner.lastName}<br/>{v.owner.email}{v.owner.phone?<><br/>{v.owner.phone}</>:null}</>:'—'}</td><td><div className="muted">{v.categories?.length?v.categories.map(category=>category.name).join(', '):v.category?.name||'Category not assigned'}</div></td><td className="muted">{v.city}<br/>{v.zone}</td><td className="muted">{new Date(v.createdAt).toLocaleDateString()}</td><td><b>{(() => { const commissions = v.categoryCommissions || {}; const cats = v.categories || []; if (!cats.length) return `${v.commissionBps/100}%`; const rates = cats.map(c => (commissions[c.id] ?? c.commissionBps) / 100); const min = Math.min(...rates), max = Math.max(...rates); return min === max ? `${min}%` : `${min}% – ${max}%`; })()}</b></td><td><span className={`status ${v.status==='APPROVED'?'completed':'cancelled'}`}>{v.status}</span></td><td><div className="vendor-actions"><button className="mini-button" disabled={busy} onClick={()=>{setEditing({...v,owner:v.owner?{...v.owner}:undefined});setEditCategory({categoryIds:v.categoryIds?.length?v.categoryIds:v.categoryId?[v.categoryId]:[],commissionBps:v.commissionBps,commissionCustom:Boolean(v.categoryCommissions&&Object.keys(v.categoryCommissions).length),categoryCommissions:v.categoryCommissions||{}});setNewPassword('');setMessage('');}}>Edit</button><button className="mini-button" disabled={busy} onClick={()=>void toggle(v)}>{v.status==='APPROVED'?'Suspend':'Approve'}</button><button className="mini-button" disabled={busy} onClick={()=>void commission(v)}>Commission</button></div></td></tr>)}</tbody></table>{!list.loading&&!rows.length&&<p className="empty">No vendors match. Register the first vendor to get started.</p>}</div><div className="live-actions"><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page}</span><button disabled={(list.data?.length||0)<20} onClick={()=>setPage(p=>p+1)}>Next</button></div>
 {editing&&<div className="modal-backdrop" onClick={()=>!busy&&setEditing(null)}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="edit-vendor-title" style={{width:720,maxHeight:'90dvh',overflow:'auto'}} onClick={e=>e.stopPropagation()}><button className="modal-close" aria-label="Close edit vendor" disabled={busy} onClick={()=>setEditing(null)}>×</button><h2 id="edit-vendor-title">Edit vendor information</h2><p><b>{editing.name}</b></p><p className="muted">Checkout requires the customer’s city and zone to match this service area. Changes apply to new checkouts.</p><form onSubmit={saveServiceArea}><div className="form-grid"><label>Business name<input required maxLength={200} value={editing.name} onChange={e=>setEditing({...editing,name:e.target.value,slug:autoSlug(e.target.value)})}/></label><label>Store slug (auto-generated)<input readOnly maxLength={180} value={editing.slug}/></label><label>Status<select value={editing.status} onChange={e=>setEditing({...editing,status:e.target.value})}><option value="APPROVED">Approved</option><option value="SUSPENDED">Suspended</option></select></label></div><ShopLogoField logo={editing.logo} onChange={logo=>setEditing({...editing,logo})}/><ShopCoverField coverImage={editing.coverImage} onChange={coverImage=>setEditing({...editing,coverImage})}/><VendorLocationFields value={{address:editing.address,city:editing.city,zone:editing.zone}} onChange={location=>setEditing({...editing,...location})}/><p className="muted">The slug follows the business name and cannot be edited.</p><VendorCategoryField value={editCategory} onChange={setEditCategory}/><VendorPayoutFields value={payoutDraft(editing.bankDetails)} onChange={bankDetails=>setEditing({...editing,bankDetails})}/><label>Description<textarea maxLength={5000} value={editing.description||''} onChange={e=>setEditing({...editing,description:e.target.value})}/></label>{editing.owner&&<><h3>Owner account</h3><div className="form-grid">{(['firstName','lastName','email','phone'] as const).map(field=><label key={field}>{({firstName:'First name',lastName:'Last name',email:'Email',phone:'Phone'})[field]}<input required={field!=='lastName'&&field!=='phone'} type={field==='email'?'email':field==='phone'?'tel':'text'} maxLength={field==='email'?254:200} value={editing.owner?.[field]||''} onChange={e=>setEditing({...editing,owner:{...editing.owner!,[field]:e.target.value}})}/></label>)}<label>New password (optional)<PasswordInput type="password" autoComplete="new-password" minLength={12} maxLength={72} value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label></div><p className="muted">Leave the password blank to keep it. Changing email or password signs out existing vendor sessions.</p></>}<p role="alert">{message}</p><div className="live-actions"><button className="primary" disabled={busy||!editing.slug||!editing.city.trim()||!editing.zone.trim()}>{busy?'Saving…':'Save changes'}</button><button type="button" disabled={busy} onClick={()=>setEditing(null)}>Cancel</button></div></form></section></div>}
 {creating&&<div className="modal-backdrop" onClick={()=>{if(!created)closeCreate();}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="vendor-title" style={{width:640,maxHeight:'90dvh',overflow:'auto'}} onClick={e=>e.stopPropagation()}>{!created&&<button className="modal-close" aria-label="Close dialog" disabled={busy} onClick={closeCreate}>×</button>}{created?<><h2 id="vendor-title">Vendor registered</h2><p><b>{created.name}</b> is approved and can sign in with these credentials.</p><dl className="settlement"><div><dt>Sign-in email</dt><dd>{created.email}</dd></div><div><dt>Temporary password</dt><dd><code>{created.password}</code></dd></div><div><dt>Store slug</dt><dd>/{created.slug}</dd></div></dl><p className="muted">This password is shown only once. Share it with the vendor now; if it is lost, set a new one from Edit.</p><div className="live-actions"><button type="button" className="primary" onClick={()=>void copyCredentials()}>Copy credentials</button><button type="button" onClick={closeCreate}>Done</button></div><p role="status">{copyMessage}</p></>:<><h2 id="vendor-title">Register a new vendor</h2><p className="muted">Creates the vendor owner account (role VENDOR) and an APPROVED store. The owner signs in with these credentials.</p><form onSubmit={submit}><div className="form-grid"><label>Owner first name<input required maxLength={200} value={draft.firstName} onChange={e=>setDraft({...draft,firstName:e.target.value})}/></label><label>Owner last name<input maxLength={200} value={draft.lastName} onChange={e=>setDraft({...draft,lastName:e.target.value})}/></label><label>Owner email<input required type="email" value={draft.email} onChange={e=>setDraft({...draft,email:e.target.value})}/></label><label>Owner phone<input required type="tel" placeholder="+923001234568" value={draft.phone} onChange={e=>setDraft({...draft,phone:e.target.value})}/></label><label>Temporary password<PasswordInput required type="password" minLength={12} maxLength={72} value={draft.password} onChange={e=>setDraft({...draft,password:e.target.value})}/></label></div><hr style={{border:0,borderTop:'1px solid #eef2f6',margin:'18px 0'}}/><div className="form-grid"><label>Business name<input required maxLength={200} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value,slug:autoSlug(e.target.value)})}/></label><label>Store slug (auto-generated)<input readOnly placeholder="gulberg-market" value={draft.slug}/></label></div><p className="muted">The slug follows the business name and cannot be edited.</p><ShopLogoField logo={draft.logo} onChange={logo=>setDraft({...draft,logo})}/><ShopCoverField coverImage={draft.coverImage} onChange={coverImage=>setDraft({...draft,coverImage})}/><VendorLocationFields value={{address:draft.address,city:draft.city,zone:draft.zone}} onChange={location=>setDraft({...draft,...location})}/><VendorCategoryField value={draft.categories} onChange={categories=>setDraft({...draft,categories})}/><VendorPayoutFields value={draft.bankDetails} onChange={bankDetails=>setDraft({...draft,bankDetails})}/><label>Description<textarea maxLength={5000} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></label><div className="live-actions"><button className="primary" disabled={busy||!draft.categories.categoryIds.length||!draft.slug}>{busy?'Registering…':'Register vendor'}</button><button type="button" disabled={busy} onClick={closeCreate}>Cancel</button></div><p role="alert">{message}</p></form></>}</section></div>}
 </section>;
}

/* --------------------------- Vendor products --------------------------- */
export {ProductReview as PlatformProducts} from './product-review';

/* ------------------------------- Riders ------------------------------- */
type RiderDraft={email:string;password:string;phone:string;firstName:string;lastName:string};
const emptyRider:RiderDraft={email:'',password:'',phone:'',firstName:'',lastName:''};
export function Riders(){
 const shifts=useApi<Shift[]>('/rider/shifts');
 const ready=useApi<VendorOrder[]>('/orders?status=READY&limit=20');
 const [draft,setDraft]=useState<RiderDraft>(emptyRider);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [assign,setAssign]=useState<Record<string,string>>({});
 const staff=useApi<StaffPage>('/admin/staff?role=RIDER&limit=100');
 const directory=staff.data?.items||[];
 const shiftByRider=useMemo(()=>{const m=new Map<string,Shift>();for(const s of shifts.data||[]){const prev=m.get(s.riderId);if(!prev||new Date(s.startedAt)>new Date(prev.startedAt))m.set(s.riderId,s);}return m;},[shifts.data]);
 async function createRider(e:React.FormEvent){e.preventDefault();setBusy(true);setMessage('');try{await api('/admin/staff','POST',{email:draft.email,password:draft.password,phone:draft.phone,firstName:draft.firstName,...(draft.lastName?{lastName:draft.lastName}:{}),role:'RIDER'});setDraft(emptyRider);staff.reload();setMessage('Rider account created. They can start a shift from the rider app.');}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}
 async function toggleRider(r:Staff){setBusy(true);setMessage('');try{await api('/admin/staff/'+r.id,'PATCH',{active:!r.active});staff.reload();setMessage(r.active?`${r.firstName} disabled.`:`${r.firstName} enabled.`);}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}
 async function assignOrder(id:string){const riderId=assign[id];if(!riderId)return;setBusy(true);setMessage('');try{await api(`/orders/${id}/assign`,'POST',{riderId});ready.reload();setMessage('Rider assigned to order.');}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}
 return <div className="dashboard-columns"><div className="main-column">
  <section className="panel"><h2><Icon name="truck"/>Create rider account</h2><p className="muted">Creates a rider login (role RIDER). Riders start shifts and update delivery status from the rider app.</p><form onSubmit={createRider}><div className="form-grid"><label>First name<input required maxLength={200} value={draft.firstName} onChange={e=>setDraft({...draft,firstName:e.target.value})}/></label><label>Last name<input maxLength={200} value={draft.lastName} onChange={e=>setDraft({...draft,lastName:e.target.value})}/></label><label>Email<input required type="email" value={draft.email} onChange={e=>setDraft({...draft,email:e.target.value})}/></label><label>Phone<input type="tel" placeholder="+923001234569" value={draft.phone} onChange={e=>setDraft({...draft,phone:e.target.value})}/></label><label>Password<PasswordInput required type="password" minLength={12} maxLength={72} value={draft.password} onChange={e=>setDraft({...draft,password:e.target.value})}/></label></div><div className="live-actions"><button className="primary" disabled={busy}>{busy?'Creating…':'Create rider'}</button></div><p role="status">{message}</p></form></section>
  <section className="panel" style={{marginTop:22}}><div className="panel-heading"><h2><Icon name="truck"/>Rider directory</h2><button onClick={staff.reload}>Refresh</button></div><p className="muted">All rider accounts, including new riders who have not started a shift yet.</p><State loading={staff.loading} error={staff.error} retry={staff.reload}/><div className="table-scroll"><table><thead><tr>{['Rider','Rider ID','Account','Latest shift','Shift status','Actions'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{directory.map(r=>{const shift=shiftByRider.get(r.id);return <tr key={r.id}><td><b>{r.firstName} {r.lastName||''}</b><div className="muted">{r.email}</div></td><td className="muted">{r.id}</td><td><span className={`status ${r.active?'completed':'cancelled'}`}>{r.active?'Active':'Disabled'}</span></td><td className="muted">{shift?new Date(shift.startedAt).toLocaleString():'—'}</td><td>{shift?<span className={`status ${statusClass(shift.endedAt?'ENDED':shift.status)}`}>{shift.endedAt?'ENDED':shift.status}</span>:'—'}</td><td><button className="mini-button" disabled={busy} onClick={()=>void toggleRider(r)}>{r.active?'Disable':'Enable'}</button></td></tr>;})}</tbody></table>{!staff.loading&&!staff.error&&!directory.length&&<p className="empty">No rider accounts yet. Create a rider account above.</p>}</div></section>
  <section className="panel" style={{marginTop:22}}><div className="panel-heading"><h2><Icon name="orders"/>Shift log</h2><button onClick={shifts.reload}>Refresh</button></div><div className="table-scroll"><table><thead><tr>{['Rider','Status','Started','Ended','Worked'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{shifts.data?.slice(0,20).map(s=><tr key={s.id}><td>{s.rider?`${s.rider.firstName} ${s.rider.lastName||''}`.trim():s.riderId}</td><td><span className={`status ${statusClass(s.status)}`}>{s.status}</span></td><td className="muted">{new Date(s.startedAt).toLocaleString()}</td><td className="muted">{s.endedAt?new Date(s.endedAt).toLocaleString():'Active'}</td><td>{(s.workedSeconds/3600).toFixed(2)} h</td></tr>)}</tbody></table></div></section>
 </div><div className="right-column">
  <section className="panel"><div className="panel-heading"><h2><Icon name="orders"/>Ready for dispatch</h2><button onClick={ready.reload}>Refresh</button></div><p className="muted">Assign an available rider to each READY order.</p><State loading={ready.loading} error={ready.error} retry={ready.reload}/>{ready.data?.map(o=><article className="panel" key={o.id} style={{border:'1px solid #eef2f6'}}><h3>{o.id}</h3><p className="muted">{money(o.totalMinor)} · {new Date(o.createdAt).toLocaleString()}</p><p className="muted">{o.order?.address.firstName} {o.order?.address.lastName}<br/>{o.order?.address.zone}, {o.order?.address.city}</p>{o.order?.deliveryWindow&&<p>Scheduled: {new Date(o.order.deliveryWindow.startsAt).toLocaleString()} – {new Date(o.order.deliveryWindow.endsAt).toLocaleString()}</p>}<select aria-label={`Rider for order ${o.id}`} value={assign[o.id]||''} onChange={e=>setAssign(v=>({...v,[o.id]:e.target.value}))}><option value="">Choose rider…</option>{directory.filter(r=>r.active).map(r=><option key={r.id} value={r.id}>{r.firstName} {r.lastName||''}</option>)}</select><div className="live-actions"><button className="primary" disabled={busy||!assign[o.id]} onClick={()=>void assignOrder(o.id)}>Assign rider</button></div></article>)}{!ready.loading&&!ready.error&&!ready.data?.length&&<p className="empty">No orders are ready for dispatch.</p>}</section>
 </div></div>;
}

/* ------------------------------- Orders ------------------------------- */
function OrderRow({label,children}:{label:string;children:React.ReactNode}){return <div><dt>{label}</dt><dd>{children}</dd></div>;}
type FullProduct={id:string;name:string;description:string;priceMinor:number;stock:number;active:boolean;images:string[];attributes:Record<string,string>;category?:{name:string};vendor?:{name:string;city:string;zone:string};reviews?:{rating:number;comment:string;createdAt:string}[]};
function ProductDetails({productId,onClose}:{productId:string;onClose:()=>void}){
 const [data,setData]=useState<FullProduct|null>(null);const [error,setError]=useState('');
 useEffect(()=>{let live=true;api<FullProduct>('/catalog/products/'+productId).then(d=>{if(live)setData(d);}).catch(()=>{if(live)setError('This product is no longer published.');});return ()=>{live=false;};},[productId]);
 const img=data?.images?.[0];
 return <div className="modal-backdrop" onClick={onClose} style={{zIndex:200}}><section className="modal" role="dialog" aria-modal="true" aria-label="Product details" style={{width:560,maxHeight:'90dvh',overflow:'auto'}} onClick={e=>e.stopPropagation()}><button className="modal-close" aria-label="Close product details" onClick={onClose}>×</button>{!data&&!error&&<p>Loading product details…</p>}{error&&<p className="muted">{error}</p>}{data&&<><h2 style={{fontSize:20}}>{data.name}</h2>{img&&<Image src={img} unoptimized alt={data.name} width={520} height={340} style={{width:'100%',height:'auto',objectFit:'contain',borderRadius:12}}/>}<p><b>{money(data.priceMinor)}</b> · {data.stock} in stock · {data.active?'Published':'Unpublished'}</p>{data.description&&<p className="muted">{data.description}</p>}{data.category&&<p className="muted">Category: {data.category.name}</p>}{data.vendor&&<p className="muted">Vendor: {data.vendor.name} · {data.vendor.zone}, {data.vendor.city}</p>}{Object.keys(data.attributes||{}).length>0&&<dl className="settlement">{Object.entries(data.attributes).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}{data.reviews&&data.reviews.length>0&&<><h3>Recent reviews</h3>{data.reviews.slice(0,5).map((r,i)=><p key={i} className="muted">★ {r.rating} — {r.comment}</p>)}</>}</>}<p className="muted" style={{fontSize:11}}>Product ID: {productId}</p></section></div>;
}
export function OrderDetails({id,onClose}:{id:string;onClose:()=>void}){
 const detail=useApi<OrderDetail>('/orders/'+id);
 const o=detail.data;
 const address=o?.order?.address;
 const customer=o?.order?.customer;
 const window=o?.order?.deliveryWindow;
 const itemTotal=o?.items.reduce((n,i)=>n+i.unitPriceMinor*i.quantity,0)||0;
 const [selectedProduct,setSelectedProduct]=useState<string|null>(null);
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if(e.key!=='Escape')return;if(selectedProduct)setSelectedProduct(null);else onClose();};addEventListener('keydown',onKey);return()=>removeEventListener('keydown',onKey);},[selectedProduct,onClose]);
 const events=o?.events||[];
 return <div className="order-backdrop" onClick={onClose}>
  <section className="order-modal" role="dialog" aria-modal="true" aria-labelledby="order-details-title" onClick={e=>e.stopPropagation()}>
   <header className="order-head">
    <span className="order-head-icon"><Icon name="orders" size={17}/></span>
    <div className="order-head-text">
     <div className="order-head-title">
      <h2 id="order-details-title">Order details</h2>
      {o&&<span className={`order-status ${statusClass(o.status)}`}><i/>{orderLabels[o.status]||o.status}</span>}
      {o?.order?.isWspan&&<span className="order-status cancelled"><i/>WSPAN · {o.order?.cancelledShipments||0} prior cancellations</span>}
     </div>
     <p className="order-head-meta">
      <span>Shipment ID: <b>{o?.id||id}</b></span>
      {o?.order?.id&&<span>Order ID: <b>{o.order.id}</b></span>}
      {o&&<span>Placed {new Date(o.createdAt).toLocaleString()}</span>}
     </p>
    </div>
    <button type="button" className="order-close" aria-label="Close order details" onClick={onClose}>×</button>
   </header>
   <State loading={detail.loading} error={detail.error} retry={detail.reload}/>
   {o&&<div className="order-body">
    <div className="order-col">
     <section className="order-card">
      <h3>Customer</h3>
      <dl className="order-rows">
       <OrderRow label="Name">{customer?`${customer.firstName} ${customer.lastName||''}`.trim():<span className="order-dim">—</span>}</OrderRow>
       <OrderRow label="Email">{customer?.email||<span className="order-dim">—</span>}</OrderRow>
       <OrderRow label="Phone">{customer?.phone||address?.phone||<span className="order-dim">—</span>}</OrderRow>
      </dl>
     </section>
     <section className="order-card">
      <h3>Delivery location</h3>
      {address?<dl className="order-rows">
       <OrderRow label="Recipient">{`${address.firstName} ${address.lastName||''}`.trim()||<span className="order-dim">—</span>}</OrderRow>
       <OrderRow label="Contact phone">{address.phone||<span className="order-dim">—</span>}</OrderRow>
       <OrderRow label="Address">{[address.building,address.apartment,address.street].filter(Boolean).join(', ')||<span className="order-dim">—</span>}</OrderRow>
       <OrderRow label="Area / City">{address.zone}, {address.city}</OrderRow>
       {address.directions&&<OrderRow label="Directions">{address.directions}</OrderRow>}
       {window&&<OrderRow label="Scheduled slot">{new Date(window.startsAt).toLocaleString()} – {new Date(window.endsAt).toLocaleString()}</OrderRow>}
       <OrderRow label="Delivery location">{typeof address.latitude==='number'&&typeof address.longitude==='number'?<a href={`https://www.google.com/maps?q=${address.latitude},${address.longitude}`} target="_blank" rel="noreferrer">Open in Google Maps ↗</a>:<span className="order-dim">No exact pin saved</span>}</OrderRow>
       {typeof o.latitude==='number'&&typeof o.longitude==='number'&&<OrderRow label="Rider location"><a href={`https://www.google.com/maps?q=${o.latitude},${o.longitude}`} target="_blank" rel="noreferrer">{o.latitude.toFixed(5)}, {o.longitude.toFixed(5)}</a></OrderRow>}
      </dl>:<p className="order-note">No delivery address on this order.</p>}
     </section>
     <section className="order-card">
      <h3>Payment</h3>
      <dl className="order-rows">
       <OrderRow label="Method">{o.order?.paymentMethod||<span className="order-dim">—</span>}</OrderRow>
       <OrderRow label="Payment status">{o.order?.payment?.status||<span className="order-dim">—</span>}</OrderRow>
       <OrderRow label="Shipment total">{money(o.totalMinor)}</OrderRow>
       <OrderRow label="COD collected">{money(o.codCollectedMinor||0)}{o.cashReceived?<span className="order-dim"> · cash received</span>:null}</OrderRow>
       {o.deliveredAt&&<OrderRow label="Delivered at">{new Date(o.deliveredAt).toLocaleString()}</OrderRow>}
      </dl>
     </section>
    </div>
    <div className="order-col">
     <section className="order-card">
      <h3>Vendor / pickup</h3>
      <dl className="order-rows">
       <OrderRow label="Store">{o.vendor?.name||<span className="order-dim">—</span>}</OrderRow>
       <OrderRow label="Pickup address">{o.vendor?[o.vendor.address,o.vendor.zone,o.vendor.city].filter(Boolean).join(', ')||<span className="order-dim">—</span>:<span className="order-dim">—</span>}</OrderRow>
       <OrderRow label="Vendor ID">{o.vendorId}</OrderRow>
      </dl>
     </section>
     <section className="order-card">
      <h3>Rider</h3>
      {o.rider?<dl className="order-rows">
       <OrderRow label="Name">{`${o.rider.firstName} ${o.rider.lastName||''}`.trim()}</OrderRow>
       <OrderRow label="Phone">{o.rider.phone||<span className="order-dim">—</span>}</OrderRow>
      </dl>:<p className="order-note">No rider assigned yet.</p>}
     </section>
     <section className="order-card">
      <h3>Status history</h3>
      {events.length?<ol className="order-steps">{events.map((e,i)=><li key={i} className={i===events.length-1?'is-current':undefined}><span className="order-step-dot">{i+1}</span><div className="order-step-text"><b>{orderLabels[e.status]||e.status}</b>{e.note&&<small>{e.note}</small>}</div><time>{new Date(e.createdAt).toLocaleString()}</time></li>)}</ol>:<p className="order-note">No status events recorded.</p>}
     </section>
    </div>
    <section className="order-card order-products">
     <h3>Products ({o.items.length})</h3>
     <div className="order-item-head"><span>Product</span><span>Qty</span><span>Unit price</span><span>Line total</span></div>
     {o.items.map(i=><div className="order-item" key={i.productId}>
      <div className="order-item-product">
       <span className="order-item-thumb">{i.image?<Image src={i.image} unoptimized alt={i.name} width={34} height={34}/>:<Icon name="box" size={16}/>}</span>
       <div>
        <button type="button" className="order-product-link" onClick={()=>setSelectedProduct(i.productId)} title="View product details">{i.name}</button>
        {i.variantName&&<p>{i.variantName}</p>}
        <p>Product ID: {i.productId}</p>
       </div>
      </div>
      <span>{i.quantity}</span>
      <span>{money(i.unitPriceMinor)}</span>
      <span>{money(i.unitPriceMinor*i.quantity)}</span>
     </div>)}
     <div className="order-totals">
      <div><span>Items subtotal</span><b>{money(itemTotal)}</b></div>
      <div><span>Discount</span><b>{money(o.discountMinor||0)}</b></div>
      <div><span>Delivery fee</span><b>{money(o.deliveryMinor||0)}</b></div>
      <div><span>Shipment total</span><b>{money(o.totalMinor)}</b></div>
      <div><span>Platform commission</span><b>{money(o.commissionMinor||0)}</b></div>
      <div><span>Vendor payable</span><b>{money(o.payableMinor||0)}</b></div>
     </div>
    </section>
    {o.failureReason&&<p className="order-alert" role="alert"><b>Failure reason</b>{o.failureReason}</p>}
    {o.proofImage&&<section className="order-card order-proof">
     <h3>Delivery photo</h3>
     <a href={o.proofImage} target="_blank" rel="noreferrer"><Image src={o.proofImage} unoptimized alt="Delivery photo uploaded by the rider" width={640} height={480}/></a>
    </section>}
   </div>}
  </section>
  {selectedProduct&&o&&<ProductDetails productId={selectedProduct} onClose={()=>setSelectedProduct(null)}/>}
 </div>;
}

export function Orders(){
 const [page,setPage]=useState(1);
 const [status,setStatus]=useState('');
 const [section,setSection]=useState('');
 const [search,setSearch]=useState('');
 const [detailId,setDetailId]=useState<string|null>(null);
 const list=useApi<VendorOrder[]>('/orders?limit=20&page='+page+(status?'&status='+status:'')+(section?'&section='+section:'')+(search?'&search='+encodeURIComponent(search):''));
 return <><section className="panel"><div className="panel-heading"><h2><Icon name="orders"/>Marketplace Orders</h2><div className="heading-actions"><input aria-label="Search orders by order ID" placeholder="Search by order ID…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/><select aria-label="Order section" value={section} onChange={e=>{setSection(e.target.value);setPage(1);}}><option value="">All orders</option><option value="regular">Regular</option><option value="wspan">WSPAN (repeat cancellations)</option></select><select aria-label="Order status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">All statuses</option>{Object.keys(orderLabels).map(v=><option key={v} value={v}>{orderLabels[v]}</option>)}</select><button onClick={list.reload}>Refresh</button></div></div><State loading={list.loading} error={list.error} retry={list.reload}/><div className="table-scroll"><table><thead><tr>{['Order','Section','Vendor','Rider','Total','Status','Created','Actions'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{list.data?.map(o=><tr key={o.id}><td><b>{o.id}</b>{o.order?.deliveryWindow&&<p>Delivery: {new Date(o.order.deliveryWindow.startsAt).toLocaleString()} – {new Date(o.order.deliveryWindow.endsAt).toLocaleString()}</p>}</td><td>{o.order?.isWspan?<span className="status cancelled">WSPAN{o.order?.cancelledShipments?` · ${o.order.cancelledShipments} cancels`:''}</span>:<span className="muted">Regular</span>}</td><td className="muted">{o.vendorId}</td><td className="muted">{o.riderId||'—'}</td><td><b>{money(o.totalMinor)}</b></td><td><span className={`status ${statusClass(o.status)}`}>{orderLabels[o.status]||o.status}</span></td><td className="muted">{new Date(o.createdAt).toLocaleString()}</td><td><button className="mini-button" aria-label={`View details for order ${o.id}`} onClick={()=>setDetailId(o.id)}>View details</button></td></tr>)}</tbody></table>{!list.loading&&!list.error&&!list.data?.length&&<p className="empty">No orders found.</p>}</div><div className="live-actions"><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page}</span><button disabled={(list.data?.length||0)<20} onClick={()=>setPage(p=>p+1)}>Next</button></div></section>{detailId&&<OrderDetails id={detailId} onClose={()=>setDetailId(null)}/>}</>;
}

/* ------------------------------ Audit log ------------------------------ */
export function AuditLogs(){
 const list=useApi<AuditLog[]>('/admin/audit-logs');
 return <section className="panel"><div className="panel-heading"><h2><Icon name="lock"/>Administrative Audit Log</h2><button onClick={list.reload}>Refresh</button></div><p className="muted">The 100 most recent administrative actions.</p><State loading={list.loading} error={list.error} retry={list.reload}/><div className="table-scroll"><table><thead><tr>{['Action','Entity','Actor','Metadata','When'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{list.data?.map(a=><tr key={a.id}><td><b>{a.action}</b></td><td className="muted">{a.entityId}</td><td className="muted">{a.actorId}</td><td className="muted">{Object.keys(a.metadata||{}).length?JSON.stringify(a.metadata):'—'}</td><td className="muted">{new Date(a.createdAt).toLocaleString()}</td></tr>)}</tbody></table>{!list.loading&&!list.data?.length&&<p className="empty">No audit entries yet.</p>}</div></section>;
}

/* ---------------------------- Notifications ---------------------------- */
export function Notifications(){
 const list=useApi<Notice[]>('/notifications');
 const [message,setMessage]=useState('');
 return <section className="panel"><h2>Notifications</h2><State loading={list.loading} error={list.error} retry={list.reload}/>{list.data?.map(n=><article key={n.id}><h3>{n.title}</h3><p>{n.body}</p><p className="muted">{new Date(n.createdAt).toLocaleString()} · {n.readAt?'Read':'Unread'}</p>{!n.readAt&&<button onClick={async()=>{try{await api('/notifications/'+n.id+'/read','PATCH');list.reload();}catch(e){setMessage((e as Error).message);}}}>Mark read</button>}</article>)}{!list.loading&&!list.error&&!list.data?.length&&<p className="empty">No notifications.</p>}<p role="alert">{message}</p></section>;
}

/* ------------------------------- Settings ------------------------------- */
export type SettingsTab = 'homepage' | 'delivery' | 'account';

const settingsTabs: { id: SettingsTab; label: string; icon: string }[] = [
  { id: 'homepage', label: 'Homepage', icon: 'grid' },
  { id: 'delivery', label: 'Delivery', icon: 'truck' },
  { id: 'account', label: 'Account', icon: 'user' },
];

export function Settings({tab = 'homepage', onTabChange}: {tab?: SettingsTab; onTabChange?: (tab: SettingsTab) => void}){
 const [internalTab,setInternalTab]=useState<SettingsTab>(tab);
 const currentTab=onTabChange?tab:internalTab;
 const handleTabChange=onTabChange||setInternalTab;
 const user=useAdminUser();
 const router=useRouter();
 const [message,setMessage]=useState('');
 const platform=useApi<{deliveryFeeMinor:number;expressDeliveryFeeMinor:number}>('/admin/settings');
 const [feeMessage,setFeeMessage]=useState('');
 const [busy,setBusy]=useState(false);

 return <div>
  <div className="filter-row" style={{display:'flex',gap:10,marginBottom:20,borderBottom:'1px solid var(--line,#e5eaf0)',paddingBottom:12}}>
   {settingsTabs.map(t=><button key={t.id} type="button" className={currentTab===t.id?'primary':'secondary'} style={{display:'inline-flex',alignItems:'center',gap:8,padding:'10px 18px',borderRadius:8,fontWeight:600,fontSize:13,cursor:'pointer'}} onClick={()=>handleTabChange(t.id)}><Icon name={t.icon} size={16}/>{t.label}</button>)}
  </div>
  {currentTab==='homepage'&&<HomepageEditor/>}
  {currentTab==='delivery'&&<section className="panel finance-page"><div className="panel-heading"><div><h2><Icon name="truck"/> Delivery settings</h2><p className="muted">Configure platform delivery fees for standard and express deliveries.</p></div><button onClick={platform.reload}>Refresh</button></div><State loading={platform.loading} error={platform.error} retry={platform.reload}/>{platform.data&&<form key={`${platform.data.deliveryFeeMinor}-${platform.data.expressDeliveryFeeMinor}`} className="business-form" onSubmit={async e=>{e.preventDefault();const d=new FormData(e.currentTarget);setBusy(true);setFeeMessage('');try{await api('/admin/settings','PUT',{deliveryFeeMinor:Math.round(Number(d.get('deliveryFee'))*100),expressDeliveryFeeMinor:Math.round(Number(d.get('expressDeliveryFee'))*100)});platform.reload();setFeeMessage('Delivery fees saved.');}catch(e){setFeeMessage((e as Error).message);}finally{setBusy(false);}}}><label>Standard delivery fee (PKR)<input name="deliveryFee" required type="number" min="0" max="10000" step="0.01" defaultValue={platform.data.deliveryFeeMinor/100}/></label><label>Express delivery fee (PKR)<input name="expressDeliveryFee" required type="number" min="0" max="10000" step="0.01" defaultValue={platform.data.expressDeliveryFeeMinor/100}/></label><p className="muted">Standard is the vendor delivery speed. Each fee is charged once per order and split across its vendors. Set 0 for free delivery.</p><button className="primary" disabled={busy}>Save delivery fees</button></form>}<p role="status">{feeMessage}</p></section>}
  {currentTab==='account'&&<section className="panel finance-page"><div className="panel-heading"><div><h2><Icon name="user"/> Account settings</h2><p className="muted">{user?.firstName} {user?.lastName} · {user?.email} · {user?.role}</p></div></div><form className="business-form" onSubmit={async e=>{e.preventDefault();const d=new FormData(e.currentTarget);setMessage('');try{await authRequest('change-password',{currentPassword:d.get('currentPassword'),newPassword:d.get('newPassword')});await authRequest('logout',{});router.replace('/');}catch(e){setMessage((e as Error).message);}}}><label>Current password<PasswordInput name="currentPassword" required type="password" maxLength={72}/></label><label>New password<PasswordInput name="newPassword" required type="password" minLength={12} maxLength={72}/></label><button className="primary">Change password and sign out</button></form><p role="status">{message}</p></section>}
 </div>;
}
