import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Link } from "expo-router";
import { api, ApiError } from "../lib/api";
import { useTheme } from "../lib/theme";
import { Button, Field, FormScreen } from "../components/ui";

export default function ForgotPasswordScreen() {
  const theme = useTheme();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (!email.trim()) {
      setError("Please enter your email.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await api("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      setSent(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <FormScreen
      title="Reset password"
      subtitle="We will send a reset link to your email"
    >
      {sent ? (
        <Text style={{ color: theme.success, marginBottom: 10 }}>
          If this email is registered, a reset link has been sent.
        </Text>
      ) : (
        <>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoComplete="email"
            placeholder="you@example.com"
          />
          {error ? (
            <Text style={{ color: theme.danger, marginBottom: 10 }}>{error}</Text>
          ) : null}
          <Button title="Send reset link" onPress={handleSubmit} loading={loading} />
        </>
      )}
      <View style={{ marginTop: 18, alignItems: "center" }}>
        <Link href="/login" asChild>
          <Pressable>
            <Text style={{ color: theme.primary }}>Back to sign in</Text>
          </Pressable>
        </Link>
      </View>
    </FormScreen>
  );
}