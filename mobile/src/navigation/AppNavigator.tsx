import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import * as SecureStore from 'expo-secure-store';

import LoginScreen from '../screens/LoginScreen';
import EventSelectScreen from '../screens/EventSelectScreen';
import ScannerScreen from '../screens/ScannerScreen';
import { theme } from '../theme';

export type RootStackParamList = {
    Login: undefined;
    EventSelect: undefined;
    Scanner: {
        eventId: string;
        eventTitle: string;
        gateId: string;
    };
};

const Stack = createStackNavigator<RootStackParamList>();

const TOKEN_KEY = 'jwt_token';

export default function AppNavigator() {
    const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

    useEffect(() => {
        checkAuth();
    }, []);

    const checkAuth = async () => {
        const token = await SecureStore.getItemAsync(TOKEN_KEY);
        setIsAuthenticated(!!token);
    };

    // Show nothing while checking auth
    if (isAuthenticated === null) return null;

    return (
        <NavigationContainer>
            <Stack.Navigator
                initialRouteName={isAuthenticated ? 'EventSelect' : 'Login'}
                screenOptions={{
                    headerStyle: {
                        backgroundColor: theme.colors.bgCard,
                        shadowColor: 'transparent',
                        elevation: 0,
                    },
                    headerTintColor: theme.colors.text,
                    headerTitleStyle: {
                        fontWeight: theme.typography.weights.semibold,
                    },
                    cardStyle: {
                        backgroundColor: theme.colors.bg,
                    },
                }}
            >
                <Stack.Screen
                    name="Login"
                    component={LoginScreen}
                    options={{ headerShown: false }}
                />
                <Stack.Screen
                    name="EventSelect"
                    component={EventSelectScreen}
                    options={{
                        headerShown: false,
                    }}
                />
                <Stack.Screen
                    name="Scanner"
                    component={ScannerScreen}
                    options={({ route }) => ({
                        title: route.params?.eventTitle || 'Scanner',
                        headerBackTitle: 'Назад',
                    })}
                />
            </Stack.Navigator>
        </NavigationContainer>
    );
}
