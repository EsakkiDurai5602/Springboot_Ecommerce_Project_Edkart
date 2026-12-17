import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { edkartApi } from './edkartApi';

export const store = configureStore({
  reducer: {
    [edkartApi.reducerPath]: edkartApi.reducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(edkartApi.middleware),
});

setupListeners(store.dispatch);
