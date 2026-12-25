import React from 'react';

export const PolandFlag = ({ className = "w-6.5 h-4.5 rounded-sm shadow-md" }: { className?: string }) => (
  <svg 
    className={`${className} inline-block align-middle shrink-0 border border-slate-800/10 select-none`} 
    viewBox="0 0 16 10" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect width="16" height="5" fill="#FFFFFF"/>
    <rect y="5" width="16" height="5" fill="#DC143C"/>
  </svg>
);

export const CzechFlag = ({ className = "w-6.5 h-4.5 rounded-sm shadow-md" }: { className?: string }) => (
  <svg 
    className={`${className} inline-block align-middle shrink-0 border border-slate-800/10 select-none`} 
    viewBox="0 0 16 10" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect width="16" height="5" fill="#FFFFFF"/>
    <rect y="5" width="16" height="5" fill="#D7141A"/>
    <path d="M0 0L8 5L0 10Z" fill="#11457E"/>
  </svg>
);

export const UKFlag = ({ className = "w-6.5 h-4.5 rounded-sm shadow-md" }: { className?: string }) => (
  <svg 
    className={`${className} inline-block align-middle shrink-0 border border-slate-800/10 select-none`} 
    viewBox="0 0 16 10" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect width="16" height="10" fill="#00247D"/>
    <path d="M0 0L16 10M16 0L0 10" stroke="#FFFFFF" strokeWidth="1.5"/>
    <path d="M0 0L16 10M16 0L0 10" stroke="#CF142B" strokeWidth="0.8"/>
    <path d="M8 0V10M0 5H16" stroke="#FFFFFF" strokeWidth="2.5"/>
    <path d="M8 0V10M0 5H16" stroke="#CF142B" strokeWidth="1.5"/>
  </svg>
);

export const ItalyFlag = ({ className = "w-6.5 h-4.5 rounded-sm shadow-md" }: { className?: string }) => (
  <svg 
    className={`${className} inline-block align-middle shrink-0 border border-slate-800/10 select-none`} 
    viewBox="0 0 16 10" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect width="5.333" height="10" fill="#009246"/>
    <rect x="5.333" width="5.334" height="10" fill="#FFFFFF"/>
    <rect x="10.667" width="5.333" height="10" fill="#CE2B37"/>
  </svg>
);

export const SpainFlag = ({ className = "w-6.5 h-4.5 rounded-sm shadow-md" }: { className?: string }) => (
  <svg
    className={`${className} inline-block align-middle shrink-0 border border-slate-800/10 select-none`}
    viewBox="0 0 16 10"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect width="16" height="10" fill="#AA151B"/>
    <rect y="2.5" width="16" height="5" fill="#F1BF00"/>
  </svg>
);

export const AustriaFlag = ({ className = "w-6.5 h-4.5 rounded-sm shadow-md" }: { className?: string }) => (
  <svg 
    className={`${className} inline-block align-middle shrink-0 border border-slate-800/10 select-none`} 
    viewBox="0 0 16 10" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect width="16" height="3.333" fill="#ED2939"/>
    <rect y="3.333" width="16" height="3.334" fill="#FFFFFF"/>
    <rect y="6.667" width="16" height="3.333" fill="#ED2939"/>
  </svg>
);


