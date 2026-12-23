import Contacts
import PassKit
import React

@objc(RainbowApplePayButtonManager)
final class RainbowApplePayButtonManager: RCTViewManager {
  override static func requiresMainQueueSetup() -> Bool { true }
  override func view() -> UIView! { RainbowPayButton() }
}

private final class RainbowPayButton: UIView {
  private let button: PKPaymentButton = {
    if #available(iOS 26.0, *) {
      return PKPaymentButton(type: .addMoney, style: .automatic, disableCardArt: true)
    }
    return PKPaymentButton(paymentButtonType: .addMoney, paymentButtonStyle: .automatic)
  }()
  override var reactAccessibilityElement: UIView! { button }
  @objc var onPress: RCTBubblingEventBlock?
  @objc var enabled = false {
    didSet {
      applyEnabledState()
    }
  }

  override init(frame: CGRect) {
    super.init(frame: frame)
    applyEnabledState()
    button.addTarget(self, action: #selector(press), for: .touchUpInside)
    addSubview(button)
  }

  required init?(coder: NSCoder) { nil }

  override func layoutSubviews() {
    super.layoutSubviews()
    button.frame = bounds
    button.cornerRadius = bounds.height / 2
  }

  private func applyEnabledState() {
    button.isEnabled = enabled
    button.alpha = enabled ? 1 : 0.4
    // PKPaymentButton sets its own accessibilityTraits without syncing .notEnabled from isEnabled.
    if enabled {
      button.accessibilityTraits.remove(.notEnabled)
    } else {
      button.accessibilityTraits.insert(.notEnabled)
    }
  }

  @objc private func press() { onPress?([:]) }
}

@objc(RainbowApplePay)
final class RainbowApplePay: NSObject, PKPaymentAuthorizationControllerDelegate {
  private let networks: [PKPaymentNetwork] = [.visa, .masterCard, .amex, .discover]
  private var controller: PKPaymentAuthorizationController?
  private var resolve: RCTPromiseResolveBlock?
  private var reject: RCTPromiseRejectBlock?
  private var handler: ((PKPaymentAuthorizationResult) -> Void)?

  @objc static func requiresMainQueueSetup() -> Bool { true }
  @objc var methodQueue: DispatchQueue { .main }

  @objc func canMakePayments(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    resolve(PKPaymentAuthorizationController.canMakePayments(usingNetworks: networks, capabilities: .capability3DS))
  }

  @objc func presentPayment(_ merchantId: String, amount: String, countryCode: String, currencyCode: String,
                            resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    guard controller == nil else {
      reject("busy", "Apple Pay is already open", nil)
      return
    }
    let request = PKPaymentRequest()
    request.merchantIdentifier = merchantId
    request.countryCode = countryCode
    request.currencyCode = currencyCode
    request.supportedNetworks = networks
    request.merchantCapabilities = .capability3DS
    request.requiredBillingContactFields = [.postalAddress, .name]
    request.requiredShippingContactFields = [.emailAddress]
    request.paymentSummaryItems = [PKPaymentSummaryItem(label: "Rainbow", amount: NSDecimalNumber(string: amount))]
    let sheet = PKPaymentAuthorizationController(paymentRequest: request)
    controller = sheet
    self.resolve = resolve
    self.reject = reject
    sheet.delegate = self
    sheet.present { presented in
      DispatchQueue.main.async {
        if !presented && self.controller === sheet {
          self.clear()
          reject("presentation", "Could not present Apple Pay", nil)
        }
      }
    }
  }

  func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didAuthorizePayment payment: PKPayment,
                                      handler completion: @escaping (PKPaymentAuthorizationResult) -> Void) {
    DispatchQueue.main.async {
      guard self.controller === controller, let resolve = self.resolve else {
        completion(PKPaymentAuthorizationResult(status: .failure, errors: nil))
        return
      }

      let email = (payment.shippingContact?.emailAddress ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let billing = payment.billingContact
      let givenName = (billing?.name?.givenName ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let familyName = (billing?.name?.familyName ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let address = billing?.postalAddress
      let addressLines = (address?.street ?? "")
        .components(separatedBy: .newlines)
        .map { $0.trimmingCharacters(in: .whitespaces) }
        .filter { !$0.isEmpty }

      var contactErrors: [Error] = []
      if email.isEmpty {
        contactErrors.append(PKPaymentRequest.paymentContactInvalidError(
          withContactField: .emailAddress,
          localizedDescription: "Email address is required"
        ))
      }
      if givenName.isEmpty || familyName.isEmpty {
        contactErrors.append(NSError(
          domain: PKPaymentErrorDomain,
          code: PKPaymentError.billingContactInvalidError.rawValue,
          userInfo: [
            PKPaymentErrorKey.contactFieldUserInfoKey.rawValue: PKContactField.name.rawValue,
            NSLocalizedDescriptionKey: "First and last name are required"
          ]
        ))
      }
      if address == nil || addressLines.isEmpty {
        contactErrors.append(PKPaymentRequest.paymentBillingAddressInvalidError(
          withKey: CNPostalAddressStreetKey,
          localizedDescription: "Billing street address is required"
        ))
      }
      if !contactErrors.isEmpty {
        // Keep the sheet open and pending promise intact so the user can fix contact fields or cancel.
        completion(PKPaymentAuthorizationResult(status: .failure, errors: contactErrors))
        return
      }

      let method = payment.token.paymentMethod
      let transactionIdentifier = payment.token.transactionIdentifier
      let network = method.network?.rawValue ?? ""
      let displayName = method.displayName ?? ""
      guard let address,
            !transactionIdentifier.isEmpty,
            !network.isEmpty,
            !displayName.isEmpty,
            displayName.unicodeScalars.count <= 64,
            !payment.token.paymentData.isEmpty else {
        completion(PKPaymentAuthorizationResult(status: .failure, errors: nil))
        let pendingReject = self.reject
        self.resolve = nil
        self.reject = nil
        self.dismiss(controller)
        pendingReject?("invalid", "Incomplete payment", nil)
        return
      }

      self.resolve = nil
      self.reject = nil
      self.handler = completion
      // Keep the PassKit deadline independent of JS scheduling and network timeouts.
      DispatchQueue.main.asyncAfter(deadline: .now() + 25) { [weak self, weak controller] in
        guard let self, let controller, self.controller === controller else { return }
        self.completeAuthorization(true)
      }

      var card = ["network": network, "displayName": displayName]
      switch method.type {
      case .credit: card["type"] = "credit"
      case .debit: card["type"] = "debit"
      case .prepaid: card["type"] = "prepaid"
      case .store: card["type"] = "store"
      default: break
      }
      let contact: [String: Any] = [
        "givenName": givenName, "familyName": familyName,
        "addressLines": addressLines,
        "country": address.country, "countryCode": address.isoCountryCode.uppercased(),
        "postalCode": address.postalCode, "locality": address.city, "administrativeArea": address.state,
        "subAdministrativeArea": address.subAdministrativeArea, "subLocality": address.subLocality
      ]
      resolve([
        "paymentData": payment.token.paymentData.base64EncodedString(),
        "transactionIdentifier": transactionIdentifier, "paymentMethod": card,
        "billingContact": contact, "shippingContact": ["emailAddress": email]
      ])
    }
  }

  @objc func completeAuthorization(_ success: Bool) {
    guard let sheet = controller, handler != nil else { return }
    finishAuthorization(success ? .success : .failure)
    if !success { dismiss(sheet) }
  }

  func paymentAuthorizationControllerDidFinish(_ controller: PKPaymentAuthorizationController) {
    DispatchQueue.main.async {
      guard self.controller === controller else { return }
      self.dismiss(controller)
    }
  }

  private func finishAuthorization(_ status: PKPaymentAuthorizationStatus) {
    guard let completion = handler else { return }
    handler = nil
    completion(PKPaymentAuthorizationResult(status: status, errors: nil))
  }

  private func dismiss(_ sheet: PKPaymentAuthorizationController) {
    finishAuthorization(.failure)
    let pendingResolve = resolve
    clear()
    sheet.dismiss(completion: nil)
    pendingResolve?(nil)
  }

  private func clear() {
    controller = nil
    handler = nil
    resolve = nil
    reject = nil
  }
}
