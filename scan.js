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
function warp(src,p){
  const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  let W=Math.max(d(p[0],p[1]),d(p[3],p[2])),H=Math.max(d(p[0],p[3]),d(p[1],p[2]));
  if(W<20||H<20)return null;
  const s=Math.min(1,1800/Math.max(W,H));W=Math.round(W*s);H=Math.round(H*s);
  const to=[[0,0],[W,0],[W,H],[0,H]],A=[],b=[];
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
  if(mode==='color'){
    for(let i=0;i<D.length;i+=4)for(let k=0;k<3;k++)D[i+k]=(D[i+k]-128)*1.35+145;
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
      const n=y*W+i;let v=(g[n]-128)*1.3+140;
      if(mode==='bw'){
        const a=Math.max(0,i-r),b=Math.min(W,i+r+1),t=Math.max(0,y-r),u=Math.min(H,y+r+1);
        const m=(sum[u*S+b]-sum[t*S+b]-sum[u*S+a]+sum[t*S+a])/((b-a)*(u-t));
        v=g[n]<m*.88?0:255;
      }
      D[n*4]=D[n*4+1]=D[n*4+2]=v;
    }
  }
  x.putImageData(img,0,0);
}

// ---------- Detección automática de los bordes de la hoja ----------
// Idea: la hoja suele ser más clara que lo que hay detrás. Se achica la foto,
// se desenfoca (para borrar el texto), se separa claro/oscuro con Otsu y se
// toma la mancha clara más grande con forma de cuadrilátero. Sus 4 esquinas
// salen de los puntos más extremos en las diagonales.
function boxBlur(g,w,h,r){
  const t=new Float32Array(w*h),o=new Float32Array(w*h),P=new Float64Array(Math.max(w,h)+1);
  for(let y=0;y<h;y++){P[0]=0;for(let i=0;i<w;i++)P[i+1]=P[i]+g[y*w+i];
    for(let i=0;i<w;i++){const a=Math.max(0,i-r),b=Math.min(w,i+r+1);t[y*w+i]=(P[b]-P[a])/(b-a)}}
  for(let i=0;i<w;i++){P[0]=0;for(let y=0;y<h;y++)P[y+1]=P[y]+t[y*w+i];
    for(let y=0;y<h;y++){const a=Math.max(0,y-r),b=Math.min(h,y+r+1);o[y*w+i]=(P[b]-P[a])/(b-a)}}
  return o;
}
function otsu(g){
  const H=new Float64Array(256),N=g.length;let sum=0;
  for(let i=0;i<N;i++)H[Math.max(0,Math.min(255,g[i]|0))]++;
  for(let i=0;i<256;i++)sum+=i*H[i];
  let wb=0,sb=0,best=-1,t=128;
  for(let i=0;i<256;i++){
    wb+=H[i];if(!wb)continue;
    const wf=N-wb;if(!wf)break;
    sb+=i*H[i];
    const mb=sb/wb,mf=(sum-sb)/wf,v=wb*wf*(mb-mf)*(mb-mf);
    if(v>best){best=v;t=i}
  }
  return t;
}
function quadArea(P){
  let a=0;for(let i=0;i<4;i++){const p=P[i],q=P[(i+1)%4];a+=p[0]*q[1]-q[0]*p[1]}
  return Math.abs(a)/2;
}
function isConvex(P){
  let sg=0;
  for(let i=0;i<4;i++){
    const a=P[i],b=P[(i+1)%4],c=P[(i+2)%4];
    const z=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
    if(!z)return false;
    if(!sg)sg=Math.sign(z);else if(Math.sign(z)!==sg)return false;
  }
  return true;
}
// g: grises (Float32Array o similar) de w*h. Devuelve 4 esquinas [x,y] o null.
function detectQuad(g,w,h){
  g=boxBlur(g,w,h,Math.max(2,Math.round(Math.max(w,h)/90)));
  const N=w*h,t=otsu(g),m=new Uint8Array(N);
  for(let i=0;i<N;i++)m[i]=g[i]>t?1:0;
  const lab=new Uint8Array(N),q=new Int32Array(N);
  let best=null;
  for(let s=0;s<N;s++){
    if(!m[s]||lab[s])continue;
    let qh=0,qt=0,area=0,lo1=1e9,hi1=-1e9,hi2=-1e9,lo2=1e9,A,B,C,D;
    q[qt++]=s;lab[s]=1;
    while(qh<qt){
      const p=q[qh++],px=p%w,py=(p/w)|0,u=px+py,v=px-py;
      area++;
      if(u<lo1){lo1=u;A=[px,py]}
      if(u>hi1){hi1=u;B=[px,py]}
      if(v>hi2){hi2=v;C=[px,py]}
      if(v<lo2){lo2=v;D=[px,py]}
      if(px>0&&m[p-1]&&!lab[p-1]){lab[p-1]=1;q[qt++]=p-1}
      if(px<w-1&&m[p+1]&&!lab[p+1]){lab[p+1]=1;q[qt++]=p+1}
      if(py>0&&m[p-w]&&!lab[p-w]){lab[p-w]=1;q[qt++]=p-w}
      if(py<h-1&&m[p+w]&&!lab[p+w]){lab[p+w]=1;q[qt++]=p+w}
    }
    if(area<N*.12)continue;
    const P=[A,C,B,D];                    // arriba-izq, arriba-der, abajo-der, abajo-izq
    const qa=quadArea(P);
    if(qa<N*.1||!isConvex(P))continue;
    const ratio=area/qa;                  // cuánto de la figura está realmente "lleno"
    if(ratio<.75)continue;
    const score=area*Math.min(1,ratio);
    if(!best||score>best.score)best={score,P,area};
  }
  // Si lo claro ocupa casi toda la foto, no hay un borde que distinguir.
  if(!best||best.area>N*.97)return null;
  return best.P;
}
// Detecta la hoja en un canvas. Devuelve esquinas en coordenadas del canvas o null.
function detectCorners(src){
  const sw=src.width,sh=src.height,s=Math.min(1,360/Math.max(sw,sh));
  const w=Math.max(8,Math.round(sw*s)),h=Math.max(8,Math.round(sh*s));
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d');x.drawImage(src,0,0,w,h);
  const D=x.getImageData(0,0,w,h).data,g=new Float32Array(w*h);
  for(let i=0;i<g.length;i++)g[i]=.299*D[i*4]+.587*D[i*4+1]+.114*D[i*4+2];
  const P=detectQuad(g,w,h);
  if(!P)return null;
  return P.map(p=>[Math.max(0,Math.min(sw,p[0]/s)),Math.max(0,Math.min(sh,p[1]/s))]);
}
