import React from 'react';
import { EmergencyProvider } from './context/EmergencyContext';
import AppNavigator from './navigation/AppNavigator';

export default function App() {
  return (
    <EmergencyProvider>
      <AppNavigator />
    </EmergencyProvider>
  );
}
