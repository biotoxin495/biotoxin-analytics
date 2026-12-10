import type {ReactNode, ReactElement} from 'react';
import type {Analytics, Pages, PageKey, Snapshot} from '../dist/index.js';
/** Page key a route resolver returns for anything unregistered; the client fails closed for the document. */
export type Unregistered='unregistered';
export function AnalyticsProvider<P extends Pages = Pages>(props:{client:Analytics<P,any>;page:PageKey<P>|Unregistered;children?:ReactNode}):ReactElement;
export function useAnalytics<P extends Pages = Pages>():Analytics<P,any>;
export function useAnalyticsSnapshot():Snapshot;
export type ConsentCopy=Partial<Record<'heading'|'description'|'privacy'|'decline'|'accept'|'close',string>>&{status?:Partial<Record<'granted'|'denied',string>>};
/** 'banner' (default) is the compact bar; 'panel' is the reference settings variant that also states the current choice. */
export type ConsentVariant='banner'|'panel';
export function ConsentBanner(props:{privacyHref?:string;className?:string;copy?:ConsentCopy;variant?:ConsentVariant}):ReactElement|null;
export function AnalyticsSettingsButton(props:{children?:ReactNode;className?:string}):ReactElement|null;
