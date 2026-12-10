<?php

namespace App\Enums;

/** How a category is ordered and counted: a cake by weight, the others by the box (D-009, D-012). */
enum CategoryUnit: string
{
    case Cake = 'cake';
    case Box = 'box';
}
