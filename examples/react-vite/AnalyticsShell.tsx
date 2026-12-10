import type {ReactNode} from 'react';
import {useLocation} from 'react-router-dom';
import {AnalyticsProvider, AnalyticsSettingsButton, ConsentBanner} from '@biotoxin/analytics/react';
import '@biotoxin/analytics/styles.css';
import {analytics} from './analytics';
import {pageKeyFor} from './registry';

export function AnalyticsShell({children}:{children:ReactNode}){
  const {pathname}=useLocation();
  // 'unregistered' is intentionally not a page key: the client fails closed for the rest of the document.
  return <AnalyticsProvider client={analytics} page={pageKeyFor(pathname)}>
    {children}
    <footer><AnalyticsSettingsButton /></footer>
    {/* variant="panel" also states the current choice when settings are reopened. Decline and Allow stay identical. */}
    <ConsentBanner privacyHref="/privacy" variant="panel" />
  </AnalyticsProvider>;
}
