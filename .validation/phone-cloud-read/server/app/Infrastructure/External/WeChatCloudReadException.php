<?php

declare(strict_types=1);

namespace WorkerAdmin\Infrastructure\External;

use RuntimeException;

/** A read failure with fixed diagnostic code; never attach provider payloads or credentials. */
final class WeChatCloudReadException extends RuntimeException
{
    public function __construct(string $reason, int $providerCode = 0)
    {
        parent::__construct($reason, $providerCode);
    }
}
