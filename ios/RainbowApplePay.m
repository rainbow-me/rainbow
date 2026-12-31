#import <React/RCTViewManager.h>

@interface RCT_EXTERN_MODULE(RainbowApplePay, NSObject)
RCT_EXTERN_METHOD(canMakePayments:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(presentPayment:(NSString *)merchantId
                  amount:(NSString *)amount
                  countryCode:(NSString *)countryCode
                  currencyCode:(NSString *)currencyCode
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(completeAuthorization:(BOOL)success)
@end

@interface RCT_EXTERN_MODULE(RainbowApplePayButtonManager, RCTViewManager)
RCT_EXPORT_VIEW_PROPERTY(onPress, RCTBubblingEventBlock)
RCT_EXPORT_VIEW_PROPERTY(enabled, BOOL)
@end
