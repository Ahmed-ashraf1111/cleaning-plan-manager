import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Link } from "expo-router";
import { ApiError, useAuth } from "../context/auth";
import { useTheme } from "../lib/theme";
import { Button, Field, FormScreen } from "../components/ui";

export default function LoginScreen() {
  const { login } = useAuth();
  const theme = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <FormScreen title="Welcome back" subtitle="Sign in to start your cleaning rounds">
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        placeholder="you@example.com"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="password"
        placeholder="Your password"
      />
      {error ? (
        <Text style={{ color: theme.danger, marginBottom: 10 }}>{error}</Text>
      ) : null}
      <Button title="Sign in" onPress={handleSubmit} loading={loading} />
      <View style={{ marginTop: 18, alignItems: "center", gap: 10 }}>
        <Link href="/forgot-password" asChild>
          <Pressable>
            <Text style={{ color: theme.primary }}>Forgot password?</Text>
          </Pressable>
        </Link>
        <Link href="/register" asChild>
          <Pressable>
            <Text style={{ color: theme.muted }}>
              No account? <Text style={{ color: theme.primary }}>Create one</Text>
            </Text>
          </Pressable>
        </Link>
      </View>
    </FormScreen>
  );
}