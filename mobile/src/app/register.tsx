import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Link } from "expo-router";
import { ApiError, useAuth } from "../context/auth";
import { useTheme } from "../lib/theme";
import { Button, Field, FormScreen } from "../components/ui";

export default function RegisterScreen() {
  const { register } = useAuth();
  const theme = useTheme();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (!name.trim() || !email.trim() || !password) {
      setError("Please fill in all fields.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await register(name.trim(), email.trim(), password);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <FormScreen title="Create account" subtitle="Register to join your cleaning team">
      <Field
        label="Full name"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        autoComplete="name"
        placeholder="Your name"
      />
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
        autoComplete="new-password"
        placeholder="At least 8 characters"
      />
      {error ? (
        <Text style={{ color: theme.danger, marginBottom: 10 }}>{error}</Text>
      ) : null}
      <Button title="Create account" onPress={handleSubmit} loading={loading} />
      <View style={{ marginTop: 18, alignItems: "center" }}>
        <Link href="/login" asChild>
          <Pressable>
            <Text style={{ color: theme.muted }}>
              Already have an account? <Text style={{ color: theme.primary }}>Sign in</Text>
            </Text>
          </Pressable>
        </Link>
      </View>
    </FormScreen>
  );
}