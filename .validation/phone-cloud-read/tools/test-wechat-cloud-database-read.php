<?php
declare(strict_types=1);
require_once dirname(__DIR__).'/server/app/Infrastructure/External/WeChatCloudReadException.php';
require_once dirname(__DIR__).'/server/app/Infrastructure/External/WeChatCloudDatabaseReader.php';
use WorkerAdmin\Infrastructure\External\WeChatCloudDatabaseReader;
use WorkerAdmin\Infrastructure\External\WeChatCloudReadException;

$checks=0;
function cloudCheck(bool $ok,string $message):void {if(!$ok)throw new RuntimeException($message);++$GLOBALS['checks'];}
function exerciseRead(array $responses, ?string $reason=null, int $code=0): array {
    $calls=[];$rejected=[];$issued=0;
    $reader=new WeChatCloudDatabaseReader(
        function()use(&$issued){return 'fixture-token-'.++$issued;},
        function($token)use(&$rejected){$rejected[]=$token;return true;},
        function($method,$url,$body)use(&$calls,&$responses){
            cloudCheck($method==='POST'&&$body===['env'=>'fixture','query'=>'fixture-query'],'read-only exact request');
            $calls[]=$url;
            $next=array_shift($responses);
            if($next instanceof Throwable)throw $next;
            return $next;
        }
    );
    $rows=null;
    try {$rows=$reader->read('fixture','fixture-query');cloudCheck($reason===null,'expected failure');}
    catch(WeChatCloudReadException $e){cloudCheck($reason!==null&&$e->getMessage()===$reason&&$e->getCode()===$code,'safe failure code');}
    return [$rows,$calls,$rejected,$issued];
}
$row=['openid'=>'fixture-owner','mobile'=>'13800000000'];
foreach([40001,40014,42001] as $code){
    [$rows,$calls,$rejected,$issued]=exerciseRead([['errcode'=>$code,'errmsg'=>'secret fixture'],['errcode'=>0,'data'=>[json_encode($row)]]]);
    cloudCheck($rows===[$row]&&count($calls)===2&&$issued===2&&$rejected===['fixture-token-1'],'one generation refresh');
}
[$rows,$calls,$rejected]=exerciseRead([['errcode'=>40014],['errcode'=>42001]],'CLOUD_TOKEN_REJECTED',42001);
cloudCheck(count($calls)===2&&$rejected===['fixture-token-1','fixture-token-2'],'bounded retry, exact rejected generations');
[$rows,$calls,$rejected]=exerciseRead([['errcode'=>-1000]],'CLOUD_QUERY_REJECTED',-1000);
cloudCheck(count($calls)===1&&$rejected===[],'non-token errors do not refresh credentials');
exerciseRead([new RuntimeException('secret fixture')],'CLOUD_TRANSPORT_UNAVAILABLE');
exerciseRead([['errcode'=>0]],'CLOUD_RESPONSE_INVALID');
exerciseRead([['errcode'=>0,'data'=>['broken']]],'CLOUD_ROW_INVALID');
exerciseRead([['errcode'=>0,'data'=>['not-a-list'=>[]]]],'CLOUD_RESPONSE_INVALID');
exerciseRead([['errcode'=>false,'data'=>[]]],'CLOUD_RESPONSE_INVALID');
[$rows]=exerciseRead([['errcode'=>0,'data'=>[]]]);
cloudCheck($rows===[],'only valid empty result means no rows');
[$rows]=exerciseRead([['errcode'=>'0','data'=>[$row]]]);
cloudCheck($rows===[$row],'decoded object compatibility');
$reader=new WeChatCloudDatabaseReader(fn()=>throw new RuntimeException('secret fixture'),fn()=>null,fn()=>throw new LogicException('must not call'));
try{$reader->read('fixture','fixture-query');throw new LogicException('expected token failure');}
catch(WeChatCloudReadException $e){cloudCheck($e->getMessage()==='CLOUD_TOKEN_UNAVAILABLE','safe token failure');}
echo "Cloud database read: $checks checks passed.\n";
