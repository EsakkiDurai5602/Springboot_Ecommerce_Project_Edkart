import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { edkartApi } from './edkartApi';

export const ReduxSessionReset = () => {
  const dispatch = useDispatch();

  useEffect(() => {
    const resetPrivateCache = () => dispatch(edkartApi.util.resetApiState());
    window.addEventListener('edkart:login', resetPrivateCache);
    window.addEventListener('edkart:logout', resetPrivateCache);
    window.addEventListener('edkart:session_expired', resetPrivateCache);
    return () => {
      window.removeEventListener('edkart:login', resetPrivateCache);
      window.removeEventListener('edkart:logout', resetPrivateCache);
      window.removeEventListener('edkart:session_expired', resetPrivateCache);
    };
  }, [dispatch]);

  return null;
};
