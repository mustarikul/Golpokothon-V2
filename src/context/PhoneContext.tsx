import React, { createContext, useContext } from 'react';

const PhoneModeContext = createContext<boolean>(false);

export const PhoneModeProvider: React.FC<{ value: boolean; children: React.ReactNode }> = ({
  value,
  children,
}) => <PhoneModeContext.Provider value={value}>{children}</PhoneModeContext.Provider>;

/** True when rendered inside the 412×915 Pixel 8a preview frame (force mobile layout regardless of outer window width). */
export function usePhoneMode(): boolean {
  return useContext(PhoneModeContext);
}
