<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Accounts made before the email had to be confirmed count as confirmed (D-021, plan 10b). */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('users')->whereNull('email_verified_at')->update(['email_verified_at' => now()]);
    }

    /** Which accounts were confirmed here is not kept, so nothing is undone. */
    public function down(): void {}
};
