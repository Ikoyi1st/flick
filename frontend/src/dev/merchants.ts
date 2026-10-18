/**
 * DEV-ONLY merchant picker data. Real authentication (Cognito) is out of scope for this assignment.
 * These are the seeded TEST dashboard tokens from the backend (see README); they are not real secrets.
 */
export interface DevMerchant {
  id: string;
  name: string;
  token: string;
}

export const DEV_MERCHANTS: readonly DevMerchant[] = [
  { id: 'a', name: 'Mama Put Kitchen', token: 'dash_test_aT7Lk2Pq9XvB4mZc8RnY5dWe3HsJ6UfG' },
  { id: 'b', name: 'Lagos Gadgets Ltd', token: 'dash_test_Zc9Rm4KtW7bXq2NvLd5YpHe8AjS3UfGg' },
];
