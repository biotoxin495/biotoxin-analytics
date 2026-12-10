import { createContext, createElement as h, useCallback, useContext, useEffect, useSyncExternalStore, useRef } from 'react';
import { serverSnapshot } from '../dist/index.js';
const Context = createContext(null);
export function AnalyticsProvider({client, page, children}) {
  // Client must be a stable module singleton, including through Strict Mode re-renders.
  useEffect(()=>{ client.start(page); client.page(page); }, [client,page]);
  return h(Context.Provider,{value:client},children);
}
export function useAnalytics(){
  const client=useContext(Context);
  if(!client) throw new Error('useAnalytics requires AnalyticsProvider');
  return client;
}
export function useAnalyticsSnapshot(){
  const client=useAnalytics();
  return useSyncExternalStore(client.subscribe,client.getSnapshot,serverSnapshot);
}
const STATUS_TEXT={granted:'Analytics is currently allowed.',denied:'Analytics is currently declined.'};
/**
 * variant 'banner' (default) is the compact bottom bar. variant 'panel' is the reference settings variant:
 * a labelled region that also states the current choice. In both, Decline and Allow are identical buttons
 * (same element, class and styling) and no choice is preselected; Escape closes settings (never the first-visit
 * prompt, which would otherwise imply a choice) and returns focus to whatever opened them.
 */
export function ConsentBanner({privacyHref='/privacy', className='', copy={}, variant='banner'}){
  const client=useAnalytics();
  const {consent,status,settingsOpen}=useAnalyticsSnapshot();
  const heading=useRef(null);
  const opener=useRef(null);
  const visible=status!=='disabled'&&(consent==='unknown'||settingsOpen);
  // Only focus when explicitly opening settings; initial prompt does not steal focus.
  useEffect(()=>{
    if(settingsOpen&&visible){
      if(typeof document!=='undefined'&&document.activeElement!==document.body&&!heading.current?.contains(document.activeElement))opener.current=document.activeElement;
      heading.current?.focus();
    } else if(opener.current){
      const el=opener.current;opener.current=null;
      if(el.isConnected&&typeof el.focus==='function')el.focus();
    }
  },[settingsOpen,visible]);
  const onKeyDown=useCallback(e=>{if(e.key==='Escape'&&settingsOpen&&consent!=='unknown'){e.stopPropagation();client.closeSettings();}},[client,settingsOpen,consent]);
  if(!visible)return null;
  const title=copy.heading??'Optional analytics';
  const panel=variant==='panel';
  return h('aside',{className:`bt-analytics-consent${panel?' bt-analytics-consent--panel':''} ${className}`.trim(),'aria-label':title,'data-variant':panel?'panel':'banner',onKeyDown},
    h('div',{className:'bt-analytics-copy'},
      h('strong',{ref:heading,tabIndex:-1},title),
      h('p',null,copy.description??'We use Google Analytics to understand how this website is used. Analytics is optional, and you can change your choice at any time.',' ',h('a',{href:privacyHref},copy.privacy??'Privacy notice')),
      panel&&settingsOpen&&STATUS_TEXT[consent]?h('p',{className:'bt-analytics-status',role:'status'},copy.status?.[consent]??STATUS_TEXT[consent]):null),
    h('div',{className:'bt-analytics-actions'},
      h('button',{type:'button',onClick:()=>client.setConsent('denied')},copy.decline??'Decline'),
      h('button',{type:'button',onClick:()=>client.setConsent('granted')},copy.accept??'Allow analytics'),
      settingsOpen&&consent!=='unknown'?h('button',{type:'button',onClick:()=>client.closeSettings()},copy.close??'Close'):null));
}
export function AnalyticsSettingsButton({children='Analytics settings',className=''}){
  const client=useAnalytics();
  const {status,settingsOpen}=useAnalyticsSnapshot();
  if(status==='disabled')return null;
  return h('button',{type:'button',className,'aria-expanded':settingsOpen,onClick:()=>client.openSettings()},children);
}
