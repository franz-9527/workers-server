<?php

declare(strict_types=1);

namespace WorkerAdmin\Domain\Identity;

/**
 * 中国大陆手机号值规则。纯函数，不依赖加密、数据库或 HTTP。
 */
final class MobileNumber
{
    public static function normalize(string $value): string
    {
        $value = trim($value);
        if ($value === '') {
            return '';
        }

        $digits = preg_replace('/\D+/', '', $value);
        if (!is_string($digits)) {
            return '';
        }
        if (strpos($digits, '0086') === 0) {
            $digits = substr($digits, 4);
        } elseif (strpos($digits, '86') === 0 && strlen($digits) === 13) {
            $digits = substr($digits, 2);
        }

        return preg_match('/^1\d{10}$/', $digits) === 1 ? $digits : '';
    }

    /** Only exact user.openid belongs to the current account. Prefer a valid current phone,
     * then the latest phone registration/change; stable document ID breaks equal timestamps.
     * Historical phone is never promoted to a current phone.
     */
    public static function selectCloudUser(array $rows,string $openid): array
    {
        $rows=array_values(array_filter($rows,static fn($row):bool=>is_array($row)&&($row['openid']??null)===$openid&&$openid!==''));
        $mobile=static fn(array $row):string=>self::normalize(is_scalar($row['mobile']??null)?(string)$row['mobile']:'');
        usort($rows,static function(array $a,array $b)use($openid,$mobile):int{
            return (int)($mobile($b)!=='')<=>(int)($mobile($a)!=='')
                ?: self::phoneTimestamp($b)<=>self::phoneTimestamp($a)
                ?: (int)(($b['_id']??'')==='u_'.$openid)<=>(int)(($a['_id']??'')==='u_'.$openid)
                ?: strcmp((string)($a['_id']??''),(string)($b['_id']??''));
        });
        if(!$rows)return [];
        $row=$rows[0];$row['mobile']=$mobile($row);
        return $row;
    }

    private static function phoneTimestamp(array $row): float
    {
        foreach(['mobileUpdatedAt','regtime','updatedAt','updatedTime','updateTime','createTime'] as $field){
            $value=$row[$field]??null;
            if(is_numeric($value)&&(float)$value>0){
                $time=(float)$value;
                return $time<100000000000?$time*1000:$time;
            }
            if(is_string($value)&&($time=strtotime($value))!==false&&$time>0)return $time*1000;
        }
        return 0;
    }

    private function __construct()
    {
    }
}
