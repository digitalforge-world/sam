<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/**
 * Profil du contrôleur connecté (application mobile) :
 * informations personnelles, mot de passe et signature.
 */
class ProfileApiController extends Controller
{
    public function update(Request $request)
    {
        $user = $request->user();

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'prenom' => 'nullable|string|max:255',
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
        ], [
            'email.unique' => 'Cette adresse email est déjà utilisée par un autre compte.',
        ]);

        $user->update($data);

        return response()->json([
            'message' => 'Profil mis à jour.',
            'user' => $user->fresh()->load('roles', 'zone'),
        ]);
    }

    public function updatePassword(Request $request)
    {
        $user = $request->user();

        $request->validate([
            'current_password' => 'required|string',
            'password' => ['required', 'confirmed', 'different:current_password', Password::min(8)],
        ], [
            'password.confirmed' => 'La confirmation ne correspond pas au nouveau mot de passe.',
            'password.different' => "Le nouveau mot de passe doit être différent de l'ancien.",
            'password.min' => 'Le nouveau mot de passe doit contenir au moins 8 caractères.',
        ]);

        if (! Hash::check($request->current_password, $user->password)) {
            return response()->json([
                'message' => 'Le mot de passe actuel est incorrect.',
                'errors' => ['current_password' => ['Le mot de passe actuel est incorrect.']],
            ], 422);
        }

        $user->password = $request->password; // haché par le cast « hashed » du modèle
        $user->save();

        // Sécurité : déconnecter les autres appareils, garder la session en cours
        $current = $user->currentAccessToken();
        $user->tokens()->when($current?->id, fn ($q, $id) => $q->where('id', '!=', $id))->delete();

        return response()->json(['message' => 'Mot de passe modifié.']);
    }

    public function signature(Request $request)
    {
        return response()->json(['signature' => $request->user()->signature]);
    }

    public function updateSignature(Request $request)
    {
        $request->validate([
            'signature' => ['required', 'string', 'starts_with:data:image/', 'max:2000000'],
        ], [
            'signature.starts_with' => 'Format de signature invalide.',
            'signature.max' => 'La signature est trop volumineuse.',
        ]);

        $user = $request->user();
        $user->signature = $request->signature;
        $user->save();

        return response()->json(['message' => 'Signature enregistrée.', 'signature' => $user->signature]);
    }

    public function deleteSignature(Request $request)
    {
        $user = $request->user();
        $user->signature = null;
        $user->save();

        return response()->json(['message' => 'Signature supprimée.']);
    }
}
