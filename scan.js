// Enderezado de perspectiva: esquinas en orden arriba-izq, arriba-der, abajo-der, abajo-izq
function solve(A,b){
  const n=b.length;
  for(let i=0;i<n;i++){
    let m=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[m][i]))m=r;
    [A[i],A[m]]=[A[m],A[i]];[b[i],b[m]]=[b[m],b[i]];
    if(Math.abs(A[i][i])<1e-9)return null;
    for(let r=0;r<n;r++){if(r===i)continue;const f=A[r][i]/A[i][i];for(let c=i;c<n;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i]}
  }
  return b.map((v,i)=>v/A[i][i]);
}
function warp(src,p,a4,margin){
  const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  let W=Math.max(d(p[0],p[1]),d(p[3],p[2])),H=Math.max(d(p[0],p[3]),d(p[1],p[2]));
  if(W<20||H<20)return null;
  const s=Math.min(1,2600/Math.max(W,H));W*=s;H*=s;
  if(a4){const long=Math.max(W,H),short=long/Math.SQRT2;if(W>H){W=long;H=short}else{H=long;W=short}}
  const M=Math.round(Math.min(W,H)*(margin||0)),iw=Math.round(W),ih=Math.round(H);
  W=iw+2*M;H=ih+2*M;
  const to=[[M,M],[M+iw,M],[M+iw,M+ih],[M,M+ih]],A=[],b=[];
  to.forEach(([x,y],i)=>{const[u,v]=p[i];
    A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);
    A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v)});
  const h=solve(A,b);if(!h)return null;
  const sw=src.width,sh=src.height,S=src.getContext('2d').getImageData(0,0,sw,sh).data;
  const out=document.createElement('canvas');out.width=W;out.height=H;
  const o=out.getContext('2d'),img=o.createImageData(W,H),D=img.data;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const q=h[6]*x+h[7]*y+1;
    const u=Math.max(0,Math.min(sw-1.001,(h[0]*x+h[1]*y+h[2])/q)),v=Math.max(0,Math.min(sh-1.001,(h[3]*x+h[4]*y+h[5])/q));
    const x0=u|0,y0=v|0,fx=u-x0,fy=v-y0,i=(y0*sw+x0)*4,j=(y*W+x)*4,r=sw*4;
    for(let c=0;c<3;c++)D[j+c]=(S[i+c]*(1-fx)+S[i+4+c]*fx)*(1-fy)+(S[i+r+c]*(1-fx)+S[i+r+4+c]*fx)*fy;
    D[j+3]=255;
  }
  o.putImageData(img,0,0);return out;
}
// Filtros. Blanco y negro usa un umbral local para tolerar sombras.
function applyFilter(c,mode){
  if(mode==='orig')return;
  const W=c.width,H=c.height,x=c.getContext('2d'),img=x.getImageData(0,0,W,H),D=img.data;
  if(mode!=='bw')flatten(D,W,H);
  if(mode==='natural'){
    for(let i=0;i<D.length;i+=4)for(let k=0;k<3;k++)D[i+k]=(D[i+k]-128)*1.08+132;
    x.putImageData(img,0,0);return;
  }
  if(mode==='doc'){documento(D,W,H);x.putImageData(img,0,0);return}
  if(mode==='color'){
    for(let i=0;i<D.length;i+=4)for(let k=0;k<3;k++)D[i+k]=(D[i+k]-128)*1.25+124;
    sharpen(D,W,H);
  }else{
    const g=new Uint8ClampedArray(W*H);
    for(let i=0;i<g.length;i++)g[i]=.299*D[i*4]+.587*D[i*4+1]+.114*D[i*4+2];
    let sum;
    const r=Math.max(8,Math.round(W/40)),S=W+1;
    if(mode==='bw'){
      sum=new Float64Array(S*(H+1));
      for(let y=0;y<H;y++){let row=0;for(let i=0;i<W;i++){row+=g[y*W+i];sum[(y+1)*S+i+1]=sum[y*S+i+1]+row}}
    }
    for(let y=0;y<H;y++)for(let i=0;i<W;i++){
      const n=y*W+i;let v=(g[n]-128)*1.3+124;
      if(mode==='bw'){
        const a=Math.max(0,i-r),b=Math.min(W,i+r+1),t=Math.max(0,y-r),u=Math.min(H,y+r+1);
        const m=(sum[u*S+b]-sum[t*S+b]-sum[u*S+a]+sum[t*S+a])/((b-a)*(u-t));
        v=g[n]<m*.88?0:255;
      }
      D[n*4]=D[n*4+1]=D[n*4+2]=v;
    }
  }
  if(mode==='gray')sharpen(D,W,H);
  x.putImageData(img,0,0);
}
// Quita sombras: estima el tono del papel por bloques y lo lleva a blanco
function flatten(D,W,H){
  const B=Math.max(16,Math.round(Math.max(W,H)/40)),nx=Math.ceil(W/B),ny=Math.ceil(H/B),bg=new Float32Array(nx*ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const v=[];
    for(let y=j*B;y<Math.min(H,(j+1)*B);y+=3)for(let x=i*B;x<Math.min(W,(i+1)*B);x+=3){const k=(y*W+x)*4;v.push(.299*D[k]+.587*D[k+1]+.114*D[k+2])}
    v.sort((a,b)=>a-b);bg[j*nx+i]=Math.max(80,v[Math.floor(v.length*.9)]);
  }
  for(let y=0;y<H;y++){
    const gy=Math.max(0,Math.min(ny-1,y/B-.5)),j=gy|0,j1=Math.min(ny-1,j+1),fy=gy-j;
    for(let x=0;x<W;x++){
      const gx=Math.max(0,Math.min(nx-1,x/B-.5)),i=gx|0,i1=Math.min(nx-1,i+1),fx=gx-i;
      const m=(bg[j*nx+i]*(1-fx)+bg[j*nx+i1]*fx)*(1-fy)+(bg[j1*nx+i]*(1-fx)+bg[j1*nx+i1]*fx)*fy;
      const k=(y*W+x)*4,f=248/m;
      D[k]*=f;D[k+1]*=f;D[k+2]*=f;
    }
  }
}
// Enfoque suave para que el texto se lea mejor
function sharpen(D,W,H){
  const S=new Uint8ClampedArray(D),r=W*4;
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
    const k=(y*W+x)*4;
    for(let c=0;c<3;c++){const i=k+c;D[i]=S[i]*3-(S[i-4]+S[i+4]+S[i-r]+S[i+r])*.5}
  }
}
// Fondo blanco, líneas oscuras y tinta de color más viva
function documento(D,W,H){
  sharpen(D,W,H);
  for(let i=0;i<D.length;i+=4){
    const r=D[i],g=D[i+1],b=D[i+2],L=.299*r+.587*g+.114*b;
    const t=Math.max(0,Math.min(1,(L-80)/(208-80)));
    const n=255*Math.pow(t,1.35);
    const sat=Math.max(r,g,b)-Math.min(r,g,b),k=sat>30?1.8:.4;
    for(let c=0;c<3;c++)D[i+c]=n>=252?255:n+(D[i+c]-L)*k;
  }
}
// Busca la hoja: la zona clara y poco saturada más grande
function detect(src){
  const s=400/Math.max(src.width,src.height),w=Math.round(src.width*s),h=Math.round(src.height*s);
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d');x.filter='blur(1.5px)';x.drawImage(src,0,0,w,h);
  const D=x.getImageData(0,0,w,h).data,v=new Uint8Array(w*h),hist=new Array(256).fill(0);
  for(let i=0;i<v.length;i++){
    const r=D[i*4],g=D[i*4+1],b=D[i*4+2];
    v[i]=Math.max(0,.299*r+.587*g+.114*b-(Math.max(r,g,b)-Math.min(r,g,b)));hist[v[i]]++;
  }
  let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];
  let n0=0,s0=0,best=0,th=128;
  for(let i=0;i<256;i++){
    n0+=hist[i];s0+=i*hist[i];const n1=v.length-n0;if(!n0||!n1)continue;
    const d=n0*n1*(s0/n0-(sum-s0)/n1)**2;if(d>best){best=d;th=i}
  }
  const seen=new Uint8Array(w*h);let big=[];
  for(let i=0;i<v.length;i++){
    if(seen[i]||v[i]<=th)continue;
    const q=[i];seen[i]=1;
    for(let k=0;k<q.length;k++){
      const p=q[k],px=p%w;
      for(const n of [px>0?p-1:-1,px<w-1?p+1:-1,p-w,p+w])
        if(n>=0&&n<v.length&&!seen[n]&&v[n]>th){seen[n]=1;q.push(n)}
    }
    if(q.length>big.length)big=q;
  }
  if(big.length<w*h*.2)return null;
  const f=[(a,b)=>-a-b,(a,b)=>a-b,(a,b)=>a+b,(a,b)=>b-a];
  return f.map(fn=>{
    let m=-1e9,pt;
    for(const p of big){const a=p%w,b=p/w|0,z=fn(a,b);if(z>m){m=z;pt=[a/s,b/s]}}
    return pt;
  });
}
