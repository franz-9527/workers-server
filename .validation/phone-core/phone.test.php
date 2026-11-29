<?php
require __DIR__.'/MobileNumber.php';
use WorkerAdmin\Domain\Identity\MobileNumber;
function eq($a,$b):void{if($a!==$b)throw new RuntimeException('fixture mismatch');}
eq(MobileNumber::normalize('+86 13800000001'),'13800000001');
eq(MobileNumber::normalize('12345'),'');
$owner='fixture-owner';
eq(MobileNumber::selectCloudUser([['openid'=>$owner,'lastmobile'=>'13800000001'],['openid'=>'other','mobile'=>'13900000002']],$owner)['mobile'],'');
eq(MobileNumber::selectCloudUser([['_id'=>'u_'.$owner,'openid'=>$owner,'mobile'=>'13800000001','mobileUpdatedAt'=>1700000000000],['_id'=>'newer','openid'=>$owner,'mobile'=>13900000002,'mobileUpdatedAt'=>1700000001],['_id'=>'history','openid'=>$owner,'lastmobile'=>'13600000004','mobileUpdatedAt'=>1900000000000]],$owner)['mobile'],'13900000002');
echo "4 synthetic PHP normalization/selection assertions passed\n";
