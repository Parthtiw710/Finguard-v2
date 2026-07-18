const { getDefaultConfig } = require("expo/metro-config");
const { withNativewind } = require("nativewind/metro");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Add WebAssembly support for expo-sqlite
config.resolver.assetExts.push('wasm');

module.exports = withNativewind(config);