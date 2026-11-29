<?php

declare(strict_types=1);

namespace WorkerAdmin\Infrastructure\External;

use Throwable;

/** Read-only databasequery transport. A rejected exact token generation may be retried once. */
final class WeChatCloudDatabaseReader
{
    public function __construct(
        private $getToken,
        private $rejectToken,
        private $request
    ) {}

    public function read(string $environment, string $query): array
    {
        for ($attempt = 0; $attempt < 2; $attempt++) {
            try {
                $token = ($this->getToken)();
                if (!is_string($token) || $token === '') throw new \RuntimeException('empty token');
            } catch (Throwable $e) {
                throw new WeChatCloudReadException('CLOUD_TOKEN_UNAVAILABLE');
            }
            try {
                $response = ($this->request)('POST',
                    'https://api.weixin.qq.com/tcb/databasequery?access_token=' . rawurlencode($token),
                    ['env' => $environment, 'query' => $query]);
            } catch (Throwable $e) {
                throw new WeChatCloudReadException('CLOUD_TRANSPORT_UNAVAILABLE');
            }
            if (!is_array($response)) throw new WeChatCloudReadException('CLOUD_RESPONSE_INVALID');
            $rawCode = $response['errcode'] ?? 0;
            if (!is_int($rawCode) && (!is_string($rawCode) || !preg_match('/^-?\d{1,9}$/D', $rawCode))) {
                throw new WeChatCloudReadException('CLOUD_RESPONSE_INVALID');
            }
            $code = (int) $rawCode;
            if (in_array($code, [40001,40014,42001], true)) {
                // Reject only the generation this read used; never erase a newer token.
                try { ($this->rejectToken)($token); }
                catch (Throwable $e) { throw new WeChatCloudReadException('CLOUD_TOKEN_UNAVAILABLE', $code); }
                if ($attempt === 0) continue;
                throw new WeChatCloudReadException('CLOUD_TOKEN_REJECTED', $code);
            }
            if ($code !== 0) throw new WeChatCloudReadException('CLOUD_QUERY_REJECTED', $code);
            if (!isset($response['data']) || !is_array($response['data']) || !array_is_list($response['data'])) {
                throw new WeChatCloudReadException('CLOUD_RESPONSE_INVALID');
            }
            $rows = [];
            foreach ($response['data'] as $row) {
                if (is_string($row)) $row = json_decode($row, true);
                if (!is_array($row) || array_is_list($row)) throw new WeChatCloudReadException('CLOUD_ROW_INVALID');
                $rows[] = $row;
            }
            return $rows;
        }
        throw new WeChatCloudReadException('CLOUD_TOKEN_REJECTED');
    }
}
