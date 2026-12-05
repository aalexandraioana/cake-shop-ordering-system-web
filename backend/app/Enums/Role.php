<?php

namespace App\Enums;

/** The four roles of P34 (CONTEXT.md). One role per user. */
enum Role: string
{
    case Customer = 'customer';
    case Confectioner = 'confectioner';
    case Courier = 'courier';
    case Owner = 'owner';
}
