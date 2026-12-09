program backend;

{$APPTYPE CONSOLE}

{$R *.res}

uses
  System.SysUtils,
  Horse,
  Horse.CORS,
  Horse.Jhonson,
  Horse.HandleException,
  Horse.Logger,
  Horse.Logger.Provider.Console,
  Horse.ServerStatic,
  Horse.GBSwagger,
  UnitDatabase in '..\..\FormsComuns\Classes\ServidoresUtils\Database\UnitDatabase.pas',
  UnitConstants in '..\..\FormsComuns\Classes\ServidoresUtils\Utils\UnitConstants.pas',
  UnitLogin.Controller in '..\..\FormsComuns\Classes\ServidoresUtils\Utils\UnitLogin.Controller.pas',
  UnitFunctions in '..\..\FormsComuns\Classes\ServidoresUtils\Utils\UnitFunctions.pas',
  UnitFuncoesComuns.Controller in 'Modulos\Utils\UnitFuncoesComuns.Controller.pas',
  UnitFuncoesComuns in '..\..\FormsComuns\Classes\ServidoresUtils\Utils\UnitFuncoesComuns.pas',
  UnitCategorias.Model in 'Modulos\Categorias\UnitCategorias.Model.pas',
  UnitCategorias.Controller in 'Modulos\Categorias\UnitCategorias.Controller.pas',
  UnitProdutos.Model in 'Modulos\Produtos\UnitProdutos.Model.pas',
  UnitProdutos.Controller in 'Modulos\Produtos\UnitProdutos.Controller.pas',
  UnitPedidos.Model in 'Modulos\Pedidos\UnitPedidos.Model.pas',
  UnitPedidos.Controller in 'Modulos\Pedidos\UnitPedidos.Controller.pas',
  UnitPedEst.Controller in 'Modulos\PedEst\UnitPedEst.Controller.pas',
  UnitPedEst.Model in 'Modulos\PedEst\UnitPedEst.Model.pas',
  UnitClientes.Model in 'Modulos\Clientes\UnitClientes.Model.pas',
  Unitclientes.Controller in 'Modulos\Clientes\Unitclientes.Controller.pas',
  UnitEntregador.Model in 'Modulos\Entregador\UnitEntregador.Model.pas',
  UnitEntregador.Controller in 'Modulos\Entregador\UnitEntregador.Controller.pas',
  UnitAdicionais.Model in 'Modulos\Adicionais\UnitAdicionais.Model.pas',
  UnitAdicionais.Controller in 'Modulos\Adicionais\UnitAdicionais.Controller.pas',
  UnitValidaTokenJWT.Middleware in 'Modulos\Middlewares\UnitValidaTokenJWT.Middleware.pas',
  UnitHorarioFuncionamento.Model in 'Modulos\Funcionamento\UnitHorarioFuncionamento.Model.pas',
  UnitHorarioFuncionamento.Controller in 'Modulos\Funcionamento\UnitHorarioFuncionamento.Controller.pas',
  UnitSubProdutos.Model in 'Modulos\SubProdutos\UnitSubProdutos.Model.pas',
  UnitSubProdutos.Controller in 'Modulos\SubProdutos\UnitSubProdutos.Controller.pas',
  UnitPedEstAdicionais.Model in 'Modulos\PedEstAdicionais\UnitPedEstAdicionais.Model.pas',
  UnitPdvSchema.Service in 'Modulos\Mesas\UnitPdvSchema.Service.pas',
  Mesas.Controller in 'Modulos\Mesas\Mesas.Controller.pas';

var
  LLogFileConfig: THorseLoggerConsoleConfig;
begin
  {$IFDEF DEBUG}
  ReportMemoryLeaksOnShutdown := True;
  {$ENDIF}
  LLogFileConfig := THorseLoggerConsoleConfig.New
                           .SetLogFormat('${request_clientip} [${time}] ${response_status}');
  try
    try
      THorseLoggerManager.RegisterProvider(THorseLoggerProviderConsole.New());
      //middlewares
      THorse.Use(CORS)
          .Use(Jhonson)
          .Use(THorseLoggerManager.HorseCallback)
          .Use(HandleException)
          .Use(MiddlewareDoc)
          .Use(HorseSwagger); // Access http://localhost:9000/swagger/doc/html
          
      //Inicio setup Documentacao
       Swagger
        .Info
          .Title('Servidor Doces Ivone')
          .Description('API Horse para o Sistema Doces Ivone')
          .Contact
            .Name('Portal.com')
            .Email('portalsoft.com@gmail.com')
            .URL('http://www.portalsoft.net.br')
          .&End
        .&End
        .AddBearerSecurity
         .AddCallBack(MiddlewareDoc)
        .&End;

      //Controllers
      try
        TPdvSchemaService.GarantirEstrutura;
      except
        on E: Exception do
          Writeln('Aviso DDL PDV: ', E.Message);
      end;

      TLoginController.Router;
      TCategoriasController.Router;
      TProdutosController.Router;
      TSubProdutosController.Router;
      TPedidosController.Router;
      TPedEstController.Router;
      TFuncoesComunsController.Router;
      TClientesController.Router;
      TEntregadorController.Router;
      TAdicionaisController.Router;
      THorarioFuncionamentoController.Router;
      TMesasController.Router;


      //start server
      THorse.Listen(ObterPorta,
      procedure
      begin
        Writeln('Servidor rodando na porta', ': ', THorse.Port.ToString);
        Readln;
      end);
    except
      on E: Exception do
        Writeln(E.ClassName, ': ', E.Message);
    end;
  finally
    LLogFileConfig.Free;
  end;
end.
