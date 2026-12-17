import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { edkartApi } from './edkartApi';
import { subscribeLiveSync, SYNC_TOPICS } from '../utils/liveSync';

const TOPIC_TO_TAGS = {
  [SYNC_TOPICS.CART]: ['Cart'],
  [SYNC_TOPICS.ORDERS]: [
    'CustomerOrders',
    'CustomerCases',
    'PaymentAttempts',
    'SellerOrders',
    'SellerCases',
    'SellerAnalytics',
    'AdminOrders',
    'AdminCases',
    'AdminAnalytics',
  ],
  [SYNC_TOPICS.PRODUCTS]: [
    'Products',
    'SellerProducts',
    'SellerInventory',
    'SellerAnalytics',
    'AdminAnalytics',
  ],
  [SYNC_TOPICS.DISCOUNTS]: ['Products', 'Cart', 'SellerProducts', 'SellerAnalytics'],
  [SYNC_TOPICS.COUPONS]: ['Cart', 'AdminAnalytics'],
};

export const ReduxSessionReset = () => {
  const dispatch = useDispatch();

  useEffect(() => {
    const resetPrivateCache = () => dispatch(edkartApi.util.resetApiState());
    window.addEventListener('edkart:login', resetPrivateCache);
    window.addEventListener('edkart:logout', resetPrivateCache);
    window.addEventListener('edkart:session_expired', resetPrivateCache);

    const unsubscribeSync = subscribeLiveSync([SYNC_TOPICS.ALL], (topics) => {
      const tags = new Set();
      for (const topic of topics) {
        if (topic === SYNC_TOPICS.ALL) {
          Object.values(TOPIC_TO_TAGS).forEach((list) => list.forEach((t) => tags.add(t)));
        } else if (TOPIC_TO_TAGS[topic]) {
          TOPIC_TO_TAGS[topic].forEach((t) => tags.add(t));
        }
      }
      if (tags.size > 0) {
        dispatch(edkartApi.util.invalidateTags([...tags]));
      }
    });

    return () => {
      window.removeEventListener('edkart:login', resetPrivateCache);
      window.removeEventListener('edkart:logout', resetPrivateCache);
      window.removeEventListener('edkart:session_expired', resetPrivateCache);
      unsubscribeSync();
    };
  }, [dispatch]);

  return null;
};
