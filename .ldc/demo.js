import { createAnalytics } from '/sdk.js';
const client = createAnalytics({enabled:false,allowedHosts:[],pages:{home:{path:'/',title:'Preview'}},events:{sample_action:{}}});
let outcome = 'No action yet';
function show(){document.querySelector('#state').textContent=JSON.stringify({snapshot:client.getSnapshot(),lastAction:outcome},null,2);}
client.subscribe(show);
for (const [id,action] of Object.entries({start:()=>client.start('home'),settings:()=>client.openSettings(),grant:()=>client.setConsent('granted'),deny:()=>client.setConsent('denied'),track:()=>client.track('sample_action'),stop:()=>client.stop()})) document.querySelector('#'+id).addEventListener('click',()=>{outcome=id+': '+String(action()??'done');show();});
show();
