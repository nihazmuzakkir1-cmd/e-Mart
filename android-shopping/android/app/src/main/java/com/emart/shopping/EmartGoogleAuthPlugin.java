package com.emart.shopping;

import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.tasks.Task;

/**
 * Minimal, secure native Google Sign-In plugin for Firebase Auth (signInWithCredential).
 *
 * Uses Google Play Services GoogleSignInClient.requestIdToken(webClientId) directly and
 * avoids legacy AccountManager.getAuthToken() / tokeninfo HTTP calls and token logcat leaks.
 */
@CapacitorPlugin(name = "EmartGoogleAuth")
public class EmartGoogleAuthPlugin extends Plugin {
    private static final int SIGN_IN_CANCELLED = 12501;
    private GoogleSignInClient googleSignInClient;
    private String configuredClientId;

    private GoogleSignInClient getOrCreateClient(String requestedClientId) {
        String resolvedClientId = (requestedClientId != null && !requestedClientId.trim().isEmpty())
            ? requestedClientId.trim()
            : getContext().getString(R.string.server_client_id).trim();

        if (googleSignInClient == null || !resolvedClientId.equals(configuredClientId)) {
            GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(resolvedClientId)
                .requestEmail()
                .requestProfile()
                .build();
            googleSignInClient = GoogleSignIn.getClient(getContext(), gso);
            configuredClientId = resolvedClientId;
        }
        return googleSignInClient;
    }

    @PluginMethod()
    public void initialize(PluginCall call) {
        try {
            String clientId = call.getString("clientId", "");
            getOrCreateClient(clientId);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to initialize Google Sign-In: " + e.getMessage(), "12500");
        }
    }

    @PluginMethod()
    public void signIn(PluginCall call) {
        try {
            String clientId = call.getString("clientId", "");
            GoogleSignInClient client = getOrCreateClient(clientId);
            Intent signInIntent = client.getSignInIntent();
            startActivityForResult(call, signInIntent, "handleSignInResult");
        } catch (Exception e) {
            call.reject("Unable to start Google Sign-In: " + e.getMessage(), "12500");
        }
    }

    @ActivityCallback
    private void handleSignInResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        if (result == null || result.getData() == null) {
            call.reject("Google Sign-In was cancelled.", String.valueOf(SIGN_IN_CANCELLED));
            return;
        }

        Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(result.getData());
        try {
            GoogleSignInAccount account = task.getResult(ApiException.class);
            if (account == null) {
                call.reject("Google Sign-In did not return an account.", "12500");
                return;
            }
            String idToken = account.getIdToken();
            if (idToken == null || idToken.trim().isEmpty()) {
                call.reject(
                    "Google Sign-In returned an empty ID token. Verify server_client_id matches the Firebase Web OAuth Client ID.",
                    "12500"
                );
                return;
            }

            JSObject authentication = new JSObject();
            authentication.put("idToken", idToken);

            JSObject user = new JSObject();
            user.put("idToken", idToken);
            user.put("authentication", authentication);
            user.put("email", account.getEmail());
            user.put("name", account.getDisplayName());
            user.put("displayName", account.getDisplayName());
            user.put("givenName", account.getGivenName());
            user.put("familyName", account.getFamilyName());
            user.put("id", account.getId());
            user.put("imageUrl", account.getPhotoUrl() != null ? account.getPhotoUrl().toString() : null);

            call.resolve(user);
        } catch (ApiException e) {
            int statusCode = e.getStatusCode();
            if (statusCode == SIGN_IN_CANCELLED) {
                call.reject("Google Sign-In was cancelled.", String.valueOf(statusCode));
            } else if (statusCode == CommonStatusCodes.DEVELOPER_ERROR) {
                call.reject(
                    "DEVELOPER_ERROR (code 10): Package com.emart.shopping SHA-1 does not match Firebase Console.",
                    String.valueOf(statusCode)
                );
            } else if (statusCode == CommonStatusCodes.NETWORK_ERROR) {
                call.reject(
                    "Network error during Google Sign-In.",
                    String.valueOf(statusCode)
                );
            } else {
                call.reject(
                    "Google Sign-In failed (status " + statusCode + ").",
                    String.valueOf(statusCode)
                );
            }
        }
    }

    @PluginMethod()
    public void signOut(PluginCall call) {
        try {
            GoogleSignInClient client = getOrCreateClient(null);
            client.signOut()
                .addOnSuccessListener(getActivity(), aVoid -> call.resolve())
                .addOnFailureListener(getActivity(), e -> call.reject("Google Sign-Out failed: " + e.getMessage()));
        } catch (Exception e) {
            call.reject("Google Sign-Out failed: " + e.getMessage());
        }
    }
}
