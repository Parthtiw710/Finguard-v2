import React, { useState, useRef, useEffect } from 'react';
import {
    ActivityIndicator,
    Image,
    TextInput,
    Text,
    View,
    Pressable,
    StyleSheet
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { OtpInput } from 'react-native-otp-entry';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { API_URL as BASE_URL } from '../utils/api';

const TOKEN_KEY = 'arcops_token';
const PROFILE_KEY = 'arcops_profile';

interface AuthFormProps {
    onSuccess?: () => void;
}

export default function AuthForm({ onSuccess }: AuthFormProps) {
    const [email, setEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [step, setStep] = useState<'email' | 'otp'>('email');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const isSendingOtp = useRef(false);
    const isVerifyingOtp = useRef(false);

    useEffect(() => {
        GoogleSignin.configure({
            webClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID,
            offlineAccess: true,
        });
    }, []);

    const handleGoogleSignIn = async () => {
        setLoading(true);
        setError('');
        setSuccess('');
        try {
            await GoogleSignin.hasPlayServices();
            try {
                await GoogleSignin.signOut();
            } catch {
                // Ignore if not signed in
            }
            const response = await GoogleSignin.signIn();
            const emailAddress = response.data?.user?.email || response.user?.email;
            
            if (!emailAddress) {
                throw new Error('Google Sign-In failed to return an email');
            }

            // Post email to verify-app route (handles both login & registration)
            const verifyRes = await fetch(`${BASE_URL}/api/auth/verify-app`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    secret: process.env.EXPO_PUBLIC_INTERNAL_SECRET || '217092af7de750d31d9b74b1987c073946503909b843eec7c4a0e39a811e6757',
                    user_email: emailAddress,
                    app_type: 'mobile'
                })
            });

            const verifyData = await verifyRes.json();
            if (!verifyRes.ok) {
                throw new Error(verifyData?.detail || 'Authentication with server failed');
            }

            if (verifyData.status === 'active') {
                await AsyncStorage?.setItem(TOKEN_KEY, verifyData.access_token);
                await AsyncStorage?.setItem(PROFILE_KEY, JSON.stringify({ email: emailAddress, user_id: verifyData.user_id }));
                setSuccess('Signed in successfully!');
                if (onSuccess) onSuccess();
            } else {
                throw new Error('Invalid status returned from server');
            }
        } catch (e: any) {
            console.log('[Google Sign-In Error]', e);
            if (e.code === statusCodes.SIGN_IN_CANCELLED) {
                setError('Google Sign-In was cancelled');
            } else if (e.code === statusCodes.IN_PROGRESS) {
                setError('Sign in already in progress');
            } else if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
                setError('Google Play Services not available or outdated');
            } else {
                setError(e.message || 'Google Sign-In failed');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleSendOtp = async () => {
        if (!email.trim() || !email.includes('@')) {
            setError('Please enter a valid email address');
            return;
        }
        if (isSendingOtp.current) return;
        isSendingOtp.current = true;
        setLoading(true);
        setError('');
        setSuccess('');
        try {
            const response = await fetch(`${BASE_URL}/api/auth/send-email-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email.trim().toLowerCase() }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data?.detail || 'Failed to send OTP.');
            
            setStep('otp');
            setSuccess('OTP code sent successfully!');
            setTimeout(() => setSuccess(''), 4000);
        } catch (e: any) {
            setError(e.message || 'Network request failed');
        } finally {
            isSendingOtp.current = false;
            setLoading(false);
        }
    };

    const handleVerifyOtp = async (codeToVerify: string) => {
        const finalOtp = codeToVerify || otp;
        if (finalOtp.length < 6) {
            setError('Please enter the 6-digit OTP code');
            return;
        }
        if (isVerifyingOtp.current) return;
        isVerifyingOtp.current = true;
        setLoading(true);
        setError('');
        setSuccess('');
        try {
            const response = await fetch(`${BASE_URL}/api/auth/verify-email-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email.trim().toLowerCase(), otp: finalOtp }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data?.detail || 'Invalid or expired OTP. Please try again.');
            
            await AsyncStorage?.setItem(TOKEN_KEY, data.access_token);
            await AsyncStorage?.setItem(PROFILE_KEY, JSON.stringify({ email: email.trim().toLowerCase(), user_id: data.user_id }));
            
            if (onSuccess) onSuccess();
        } catch (e: any) {
            setError(e.message || 'Verification failed');
        } finally {
            isVerifyingOtp.current = false;
            setLoading(false);
        }
    };

    return (
        <View className="w-full">
            {/* Heading */}
            <Text className="text-[28px] font-extrabold text-white mb-6 tracking-tight text-center">Welcome to FinGuard</Text>

            {/* Google button */}
            <Pressable
                onPress={handleGoogleSignIn}
                style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }]}
                className="flex-row items-center justify-center bg-[#09090b] border-[0.5px] border-[#ea7a53] rounded-xl py-[14px] mb-5"
            >
                <Image
                    source={require('../assets/images/google.png')}
                    style={{ width: 20, height: 20, marginRight: 10 }}
                    resizeMode="contain"
                />
                <Text className="text-[15px] text-white font-semibold">Continue with Google</Text>
            </Pressable>

            {/* OR divider */}
            <View className="flex-row items-center mb-5">
                <View className="flex-1 h-px bg-[#18181b]" />
                <Text className="mx-3 text-[#3f3f46] text-xs font-semibold tracking-wider">OR</Text>
                <View className="flex-1 h-px bg-[#18181b]" />
            </View>

            {/* Error banner */}
            {!!error && (
                <View className="flex-row items-center bg-[#ef444415] border border-[#ef4444] px-3 py-2.5 rounded-xl mb-4 gap-2">
                    <MaterialIcons name="error-outline" size={16} color="#ef4444" />
                    <Text className="text-[#fca5a5] text-sm flex-1">{error}</Text>
                </View>
            )}

            {/* Success banner */}
            {!!success && (
                <View className="flex-row items-center bg-[#ea7a5315] border border-[#ea7a53] px-3 py-2.5 rounded-xl mb-4 gap-2">
                    <MaterialIcons name="check-circle" size={16} color="#ea7a53" />
                    <Text className="text-[#ea7a53] text-sm flex-1">{success}</Text>
                </View>
            )}

            {/* ── Email step ── */}
            {step === 'email' && (
                <View className="gap-3">
                    <View className="flex-row items-center bg-[#09090b] border-[0.5px] border-[#ea7a53] rounded-xl px-3 py-[13px] gap-2.5">
                        <MaterialIcons name="mail-outline" size={18} color="#52525b" />
                        <TextInput
                            style={styles.input}
                            placeholder="Email address"
                            placeholderTextColor="#52525b"
                            value={email}
                            onChangeText={(text) => { setEmail(text); setError(''); }}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                            editable={!loading}
                        />
                    </View>

                    <Pressable
                        onPress={handleSendOtp}
                        disabled={loading}
                        style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
                        className={`flex-row items-center justify-center bg-[#ea7a53] rounded-xl py-[14px] gap-1.5 ${loading ? 'opacity-40' : ''}`}
                    >
                        {loading
                            ? <ActivityIndicator size="small" color="#ffffff" />
                            : <>
                                <Text className="text-base text-white font-bold">Continue with Email</Text>
                                <MaterialIcons name="arrow-forward" size={18} color="#ffffff" />
                            </>
                        }
                    </Pressable>
                </View>
            )}

            {/* ── OTP step ── */}
            {step === 'otp' && (
                <View className="gap-4">
                    {/* Sent-to banner */}
                    <View className="flex-row items-center bg-[#ea7a531a] border border-[#ea7a5340] px-3 py-2.5 rounded-xl gap-2">
                        <MaterialIcons name="check-circle-outline" size={16} color="#ea7a53" />
                        <Text className="text-[#ea7a53] text-sm flex-1">
                            Code sent to <Text className="font-bold">{email}</Text>
                        </Text>
                    </View>

                    <Text className="text-[#a1a1aa] text-[13px] text-center">
                        Enter 6-digit verification code
                    </Text>

                    {/* OTP boxes */}
                    <View className="items-center justify-center my-1">
                        <OtpInput
                            numberOfDigits={6}
                            focusColor="#ea7a53"
                            onTextChange={(text) => { setOtp(text); setError(''); }}
                            onFilled={(text) => { setOtp(text); handleVerifyOtp(text); }}
                            theme={{
                                pinCodeContainerStyle: {
                                    width: 38, height: 44,
                                    borderWidth: 0.5, borderColor: '#ea7a53',
                                    borderRadius: 8, backgroundColor: '#09090b',
                                },
                                pinCodeTextStyle: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
                                focusStickStyle: { backgroundColor: '#ea7a53', width: 2, height: 18 },
                                focusedPinCodeContainerStyle: { borderColor: '#ea7a53', borderWidth: 1.5 },
                            }}
                        />
                    </View>

                    <Pressable
                        onPress={() => handleVerifyOtp(otp)}
                        disabled={loading || otp.length < 6}
                        style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
                        className={`flex-row items-center justify-center bg-[#ea7a53] rounded-xl py-[14px] ${loading || otp.length < 6 ? 'opacity-40' : ''}`}
                    >
                        {loading
                            ? <ActivityIndicator size="small" color="#ffffff" />
                            : <Text className="text-base text-white font-bold">Verify Code</Text>
                        }
                    </Pressable>

                    <Pressable
                        onPress={() => { setStep('email'); setError(''); setOtp(''); }}
                        className="items-center justify-center py-2"
                    >
                        <Text className="text-[#71717a] text-sm">← Use a different email address</Text>
                    </Pressable>
                </View>
            )}

            {/* Footer */}
            <Text className="text-[#3f3f46] text-xs text-center mt-8 leading-5">
                By continuing you agree to ArcOps{' '}
                <Text className="text-[#52525b] underline">Terms</Text>
                {' '}&amp;{' '}
                <Text className="text-[#52525b] underline">Privacy</Text>.
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    input: {
        flex: 1,
        fontSize: 15,
        color: '#ffffff',
        paddingVertical: 0,
    },
});
