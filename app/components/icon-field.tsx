'use client';
import {useState} from 'react';
import {api} from './commerce-client';

// Common category glyphs offered as one-click choices, so admins don't have to
// hunt for and paste icon characters by hand.
const presets = ['🛒','🥦','📱','💻','👗','🏠','💄','💊','🍼','⚽','🚗','🧸','⌚','📚','🎁','🎧','🍎','🥤','🐾','☕','🔧','👟','✿','◇'];

export const isIconImage = (icon: string) => icon.startsWith('http://') || icon.startsWith('https://') || icon.startsWith('/api/media/') || icon.startsWith('/uploads/') || icon.startsWith('/shop/') || icon.startsWith('/category/') || icon.startsWith('/product/');

export function IconField({value,onChange,onUploading}:{value:string;onChange:(value:string)=>void;onUploading:(busy:boolean)=>void}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  return <fieldset style={{margin:'12px 0'}}><legend>Icon</legend>
    <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:8}}>
      <span style={{display:'grid',placeItems:'center',width:48,height:48,borderRadius:'50%',border:'1px solid #dbe5e0',background:'#f6faf7',fontSize:24,overflow:'hidden',flexShrink:0}}>
        {isIconImage(value)?<img src={value} alt="Icon preview" style={{width:'100%',height:'100%',objectFit:'contain'}}/>:value}
      </span>
      <small>Pick an icon below, upload an image, or type / paste your own.</small>
    </div>
    <div role="group" aria-label="Choose an icon" style={{display:'grid',gridTemplateColumns:'repeat(12,1fr)',gap:4,marginBottom:8}}>
      {presets.map(icon=><button type="button" key={icon} aria-pressed={value===icon} title={icon} disabled={busy} onClick={()=>onChange(icon)} style={{fontSize:18,padding:'4px 0',background:value===icon?'#e7f7d8':'#fff',border:'1px solid '+(value===icon?'#93de1e':'#dbe5e0'),borderRadius:6,cursor:'pointer'}}>{icon}</button>)}
    </div>
    <label>Upload icon image
      <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async e=>{
        const file=e.target.files?.[0];
        e.target.value='';
        if(!file)return;
        if(file.size>5*1024*1024){setMessage('Maximum file size is 5 MB.');return;}
        setBusy(true);onUploading(true);setMessage('');
        try {
          const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Unable to read image'));reader.readAsDataURL(file);});
          const result=await api<{url:string}>('/uploads','POST',{filename:file.name,kind:'IMAGE',data});
          onChange(result.url);
          setMessage('Uploaded. Publish the homepage to apply it.');
        } catch(error) {setMessage((error as Error).message);}
        finally {setBusy(false);onUploading(false);}
      }}/>
      <small role="status">{busy?'Uploading icon…':message||'PNG, JPEG or WebP up to 5 MB. A square image works best.'}</small>
    </label>
    <label>Or type / paste an icon
      <input required maxLength={2000} value={value} onChange={e=>onChange(e.target.value)}/>
      <small>An emoji like 🛒, a symbol, or an image URL such as /api/media/…</small>
    </label>
  </fieldset>;
}
