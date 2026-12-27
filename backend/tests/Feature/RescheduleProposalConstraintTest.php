<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\DatabaseRules;
use Tests\TestCase;

/** An order has at most one open reschedule proposal at a time (Q-020, D-024). */
class RescheduleProposalConstraintTest extends TestCase
{
    use DatabaseRules, RefreshDatabase;

    private function propose(int $order, string $status = 'open'): void
    {
        DB::table('reschedule_proposals')->insert([
            'order_id' => $order, 'original_date' => '2026-12-15', 'proposed_date' => '2026-12-17', 'reason' => 'capacity', 'status' => $status,
        ]);
    }

    public function test_a_second_open_proposal_for_the_same_order_is_refused(): void
    {
        $order = $this->insertOrder(['status' => 'waiting_for_customer']);
        $this->propose($order);

        $this->assertRejected(fn () => $this->propose($order), self::UNIQUE_VIOLATION, 'two open proposals');
    }

    public function test_after_a_declined_proposal_a_new_open_one_is_fine(): void
    {
        $order = $this->insertOrder(['status' => 'waiting_for_customer']);
        $this->propose($order, 'declined');
        $this->propose($order);

        $this->assertSame(2, DB::table('reschedule_proposals')->count());
    }

    public function test_it_refuses_a_status_outside_open_accepted_declined(): void
    {
        $order = $this->insertOrder();

        $this->assertRejected(fn () => $this->propose($order, 'expired'), self::CHECK_VIOLATION, 'status "expired"');
    }
}
