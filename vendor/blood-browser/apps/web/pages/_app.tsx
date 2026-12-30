import type { AppProps } from 'next/app';
import '@/styles/brand.css';
import '@/styles/home.css';

export default function App({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
