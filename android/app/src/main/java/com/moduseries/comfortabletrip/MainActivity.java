package com.moduseries.comfortabletrip;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // 다른 앱의 "열기"·"공유"로 받은 여행 파일을 앱에 넘기는 내장 플러그인
        registerPlugin(TripInboxPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
